import AVFoundation
import CryptoKit
import ExpoModulesCore

// On-device pieces the JavaScript side cannot do itself: ONNX Runtime sessions for the speech
// recogniser and the voice, the microphone (resampled to 16 kHz mono) and the speaker.
//
// Tensors cross in two steps so that no JavaScript memory is read off the JavaScript thread:
// ortFeed copies each input, ortRun runs on a background queue, ortTake hands each output back.
// Long calls run on this module's own queue: Expo's shared queue would hold up every other module.

private struct Staged {
  let name: String
  let type: String
  let shape: [NSNumber]
  let data: Data
}

private func failure(_ message: String) -> Exception {
  return Exception(name: "MeiteilonError", description: message)
}

private final class Recorder {
  private let engine = AVAudioEngine()
  private var converter: AVAudioConverter?
  private var samples: [Float] = []
  private let lock = NSLock()
  private var running = false
  private let target = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 16000, channels: 1, interleaved: false)!

  func start() throws {
    _ = stop()
    let session = AVAudioSession.sharedInstance()
    try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker])
    try session.setActive(true)
    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0, let conv = AVAudioConverter(from: format, to: target) else {
      throw failure("The microphone could not be opened.")
    }
    converter = conv
    input.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] buffer, _ in
      self?.append(buffer)
    }
    engine.prepare()
    try engine.start()
    running = true
  }

  private func append(_ buffer: AVAudioPCMBuffer) {
    guard let conv = converter else { return }
    let ratio = target.sampleRate / buffer.format.sampleRate
    let capacity = AVAudioFrameCount(Double(buffer.frameLength) * ratio) + 64
    guard let out = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: capacity) else { return }
    var fed = false
    var error: NSError?
    conv.convert(to: out, error: &error) { _, status in
      if fed {
        status.pointee = .noDataNow
        return nil
      }
      fed = true
      status.pointee = .haveData
      return buffer
    }
    guard error == nil, let channel = out.floatChannelData else { return }
    let n = Int(out.frameLength)
    lock.lock()
    samples.append(contentsOf: UnsafeBufferPointer(start: channel[0], count: n))
    lock.unlock()
  }

  func stop() -> [Float] {
    if running {
      engine.inputNode.removeTap(onBus: 0)
      engine.stop()
      running = false
    }
    lock.lock()
    let out = samples
    samples.removeAll()
    lock.unlock()
    return out
  }
}

private final class PlayerDelegate: NSObject, AVAudioPlayerDelegate {
  private var done: (() -> Void)?
  init(_ done: @escaping () -> Void) { self.done = done }
  func finish() {
    let d = done
    done = nil
    d?()
  }
  func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) { finish() }
  func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) { finish() }
}

public class MeiteilonNativeModule: Module {
  private var sessions: [Int: MLOrtSession] = [:]
  private var feeds: [Int: [Staged]] = [:]
  private var outputs: [Int: [String: Data]] = [:]
  private var nextId = 1
  private let lock = NSLock()
  private let work = DispatchQueue(label: "ai.meiteilon.native", qos: .userInitiated, attributes: .concurrent)
  private let recorder = Recorder()
  private var recording = Data()
  private var player: AVAudioPlayer?
  private var playerDelegate: PlayerDelegate?

  private func run(_ promise: Promise, _ body: @escaping () throws -> Any?) {
    work.async {
      do {
        promise.resolve(try body())
      } catch {
        promise.reject("ERR_MEITEILON", error.localizedDescription)
      }
    }
  }

  private func session(_ id: Int) throws -> MLOrtSession {
    lock.lock()
    defer { lock.unlock() }
    guard let s = sessions[id] else { throw failure("No model session \(id)") }
    return s
  }

  public func definition() -> ModuleDefinition {
    Name("MeiteilonNative")

    // ---------------------------------------------------------------- files
    // SHA-256 of a downloaded file, in hex, read in 1 MB pieces off the JS thread.
    AsyncFunction("sha256") { (path: String, promise: Promise) in
      self.run(promise) {
        let clean = path.hasPrefix("file://") ? (URL(string: path)?.path ?? String(path.dropFirst(7))) : path
        guard let h = FileHandle(forReadingAtPath: clean) else { throw failure("Cannot open \(clean)") }
        defer { try? h.close() }
        var hasher = SHA256()
        while true {
          let chunk = h.readData(ofLength: 1 << 20)
          if chunk.isEmpty { break }
          hasher.update(data: chunk)
        }
        return hasher.finalize().map { String(format: "%02x", $0) }.joined()
      }
    }

    // ---------------------------------------------------------------- ONNX Runtime
    AsyncFunction("ortLoad") { (path: String, threads: Int, promise: Promise) in
      self.run(promise) {
        let clean = path.hasPrefix("file://") ? (URL(string: path)?.path ?? String(path.dropFirst(7))) : path
        let s = try MLOrtSession(path: clean, threads: Int32(threads))
        self.lock.lock()
        let id = self.nextId
        self.nextId += 1
        self.sessions[id] = s
        self.lock.unlock()
        return ["id": id, "inputs": s.inputNames, "outputs": s.outputNames] as [String: Any]
      }
    }

    Function("ortFeed") { (id: Int, name: String, type: String, dims: [Int], data: Data) in
      self.lock.lock()
      self.feeds[id, default: []].append(Staged(name: name, type: type, shape: dims.map { NSNumber(value: $0) }, data: data))
      self.lock.unlock()
    }

    AsyncFunction("ortRun") { (id: Int, names: [String], promise: Promise) in
      self.run(promise) {
        let s = try self.session(id)
        self.lock.lock()
        let staged = self.feeds[id] ?? []
        self.feeds[id] = []
        self.lock.unlock()
        let result = try s.run(withNames: staged.map { $0.name }, types: staged.map { $0.type },
                               shapes: staged.map { $0.shape }, datas: staged.map { $0.data }, outputs: names)
        var info: [[String: Any]] = []
        self.lock.lock()
        for t in result {
          self.outputs[id, default: [:]][t.name] = t.data
          info.append(["name": t.name, "type": t.type, "dims": t.shape])
        }
        self.lock.unlock()
        return info
      }
    }

    Function("ortTake") { (id: Int, name: String) throws -> ArrayBuffer in
      self.lock.lock()
      let data = self.outputs[id]?.removeValue(forKey: name)
      self.lock.unlock()
      guard let data else { throw failure("No output \(name)") }
      return try ArrayBuffer.copy(data: data)
    }

    Function("ortRelease") { (id: Int) in
      self.lock.lock()
      self.sessions.removeValue(forKey: id)
      self.feeds.removeValue(forKey: id)
      self.outputs.removeValue(forKey: id)
      self.lock.unlock()
    }

    // ---------------------------------------------------------------- microphone
    Function("recPermitted") { () -> Bool in
      return AVAudioSession.sharedInstance().recordPermission == .granted
    }

    AsyncFunction("recPermission") { (promise: Promise) in
      if #available(iOS 17.0, *) {
        AVAudioApplication.requestRecordPermission { granted in promise.resolve(granted) }
      } else {
        AVAudioSession.sharedInstance().requestRecordPermission { granted in promise.resolve(granted) }
      }
    }

    AsyncFunction("recStart") { (promise: Promise) in
      DispatchQueue.main.async {
        do {
          self.recording = Data()
          try self.recorder.start()
          promise.resolve(16000)
        } catch {
          promise.reject("ERR_MEITEILON", error.localizedDescription)
        }
      }
    }

    AsyncFunction("recStop") { (promise: Promise) in
      DispatchQueue.main.async {
        let samples = self.recorder.stop()
        self.recording = samples.withUnsafeBufferPointer { Data(buffer: $0) }
        promise.resolve(["rate": 16000, "samples": samples.count] as [String: Any])
      }
    }

    Function("recTake") { () throws -> ArrayBuffer in
      let data = self.recording
      self.recording = Data()
      return try ArrayBuffer.copy(data: data)
    }

    // ---------------------------------------------------------------- speaker
    // wav: a WAV file's bytes. playStaged resolves when it has played (or was stopped).
    Function("playStage") { (wav: Data) in
      self.lock.lock()
      self.stagedWav = wav
      self.lock.unlock()
    }

    AsyncFunction("playStaged") { (promise: Promise) in
      self.lock.lock()
      let wav = self.stagedWav
      self.stagedWav = nil
      self.lock.unlock()
      DispatchQueue.main.async {
        guard let wav, wav.count > 44 else {
          promise.resolve(nil)
          return
        }
        do {
          let session = AVAudioSession.sharedInstance()
          try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker])
          try session.setActive(true)
          let p = try AVAudioPlayer(data: wav)
          let delegate = PlayerDelegate { promise.resolve(nil) }
          p.delegate = delegate
          self.player = p
          self.playerDelegate = delegate
          if !p.play() { delegate.finish() }
        } catch {
          promise.reject("ERR_MEITEILON", error.localizedDescription)
        }
      }
    }

    Function("stopPlayback") {
      DispatchQueue.main.async {
        self.player?.stop()
        self.playerDelegate?.finish()
      }
    }
  }

  private var stagedWav: Data?
}
