package ai.meiteilon.nativeaudio

import ai.onnxruntime.OnnxJavaType
import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.Manifest
import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.os.Build
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.jni.ArrayBuffer
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.typedarray.Uint8Array
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

// On-device pieces the JavaScript side cannot do itself: ONNX Runtime sessions for the speech
// recogniser and the voice, the microphone (16 kHz mono when the phone allows it) and the speaker.
//
// Tensors cross in two steps so that no JavaScript memory is read off the JavaScript thread:
// ortFeed copies each input, ortRun runs on a background thread, ortTake hands each output back.
// Long calls run on this module's own threads: Expo's shared queue would hold up every other module.

private class Staged(val type: OnnxJavaType, val dims: LongArray, val bytes: ByteBuffer)

private class Held(val session: OrtSession) {
  val feeds = LinkedHashMap<String, Staged>()
  val outputs = HashMap<String, ByteBuffer>()
}

private fun javaType(name: String): OnnxJavaType = when (name) {
  "float32" -> OnnxJavaType.FLOAT
  "int64" -> OnnxJavaType.INT64
  "int32" -> OnnxJavaType.INT32
  "bool" -> OnnxJavaType.BOOL
  "uint8" -> OnnxJavaType.UINT8
  else -> throw IllegalArgumentException("Unsupported tensor type: $name")
}

private fun typeName(type: OnnxJavaType): String = when (type) {
  OnnxJavaType.FLOAT -> "float32"
  OnnxJavaType.INT64 -> "int64"
  OnnxJavaType.INT32 -> "int32"
  OnnxJavaType.BOOL -> "bool"
  OnnxJavaType.UINT8 -> "uint8"
  else -> type.name.lowercase()
}

private fun direct(size: Int): ByteBuffer = ByteBuffer.allocateDirect(size).order(ByteOrder.nativeOrder())

private class Recorder {
  private var record: AudioRecord? = null
  private var thread: Thread? = null
  @Volatile private var running = false
  private val pcm = ByteArrayOutputStream()
  var rate = 16000
    private set

  @SuppressLint("MissingPermission")
  fun start() {
    stop()
    synchronized(pcm) { pcm.reset() }
    for (r in intArrayOf(16000, 48000, 44100)) {
      val min = AudioRecord.getMinBufferSize(r, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
      if (min <= 0) continue
      val rec = try {
        AudioRecord(MediaRecorder.AudioSource.MIC, r, AudioFormat.CHANNEL_IN_MONO,
          AudioFormat.ENCODING_PCM_16BIT, maxOf(min, r))
      } catch (e: Exception) {
        null
      } ?: continue
      if (rec.state != AudioRecord.STATE_INITIALIZED) {
        rec.release()
        continue
      }
      record = rec
      rate = r
      break
    }
    val rec = record ?: throw IllegalStateException("The microphone could not be opened.")
    running = true
    rec.startRecording()
    thread = Thread {
      val buf = ByteArray(4096)
      while (running) {
        val n = rec.read(buf, 0, buf.size)
        if (n > 0) synchronized(pcm) { pcm.write(buf, 0, n) }
      }
    }.also { it.start() }
  }

  // The recording as float32 samples, little-endian.
  fun stop(): ByteBuffer {
    running = false
    thread?.join(2000)
    thread = null
    record?.let {
      try { it.stop() } catch (_: Exception) {}
      it.release()
    }
    record = null
    val bytes = synchronized(pcm) { pcm.toByteArray().also { pcm.reset() } }
    val shorts = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
    val out = direct(shorts.remaining() * 4)
    while (shorts.hasRemaining()) out.putFloat(shorts.get() / 32768f)
    out.rewind()
    return out
  }
}

class MeiteilonNativeModule : Module() {
  // ONNX Runtime reports usage telemetry by default; switch it off (the
  // uploader that starts with the app is also removed in AndroidManifest.xml).
  private val env: OrtEnvironment by lazy {
    OrtEnvironment.getEnvironment().also { runCatching { it.setTelemetry(false) } }
  }
  private val sessions = ConcurrentHashMap<Int, Held>()
  private val nextId = AtomicInteger(1)
  private val recorder = Recorder()
  private var recording: ByteBuffer? = null
  @Volatile private var track: AudioTrack? = null
  private var staged: ByteArray? = null
  private val pool = Executors.newCachedThreadPool()

  private fun held(id: Int): Held = sessions[id] ?: throw IllegalStateException("No model session $id")

  private fun work(promise: Promise, body: () -> Any?) {
    pool.execute {
      try {
        promise.resolve(body())
      } catch (e: Throwable) {
        promise.reject("ERR_MEITEILON", e.message ?: e.toString(), e)
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("MeiteilonNative")

    // ---------------------------------------------------------------- files
    // SHA-256 of a downloaded file, in hex, read in 1 MB pieces off the JS thread.
    AsyncFunction("sha256") { path: String, promise: Promise -> work(promise) {
      val md = java.security.MessageDigest.getInstance("SHA-256")
      java.io.FileInputStream(path.removePrefix("file://")).use { input ->
        val buf = ByteArray(1 shl 20)
        while (true) {
          val n = input.read(buf)
          if (n < 0) break
          md.update(buf, 0, n)
        }
      }
      md.digest().joinToString("") { "%02x".format(it) }
    } }

    // ---------------------------------------------------------------- ONNX Runtime
    AsyncFunction("ortLoad") { path: String, threads: Int, promise: Promise -> work(promise) {
      val opts = OrtSession.SessionOptions()
      opts.setIntraOpNumThreads(threads)
      opts.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT)
      val session = env.createSession(path.removePrefix("file://"), opts)
      val id = nextId.getAndIncrement()
      sessions[id] = Held(session)
      mapOf("id" to id, "inputs" to session.inputNames.toList(), "outputs" to session.outputNames.toList())
    } }

    Function("ortFeed") { id: Int, name: String, type: String, dims: List<Int>, data: Uint8Array ->
      val h = held(id)
      val copy = ByteArray(data.byteLength)
      data.read(copy, 0, data.byteLength)
      val buf = direct(copy.size)
      buf.put(copy)
      buf.rewind()
      synchronized(h) { h.feeds[name] = Staged(javaType(type), LongArray(dims.size) { dims[it].toLong() }, buf) }
      Unit
    }

    AsyncFunction("ortRun") { id: Int, names: List<String>, promise: Promise -> work(promise) {
      val h = held(id)
      val feeds = synchronized(h) { LinkedHashMap(h.feeds).also { h.feeds.clear() } }
      val tensors = LinkedHashMap<String, OnnxTensor>()
      try {
        for ((name, f) in feeds) tensors[name] = OnnxTensor.createTensor(env, f.bytes, f.dims, f.type)
        h.session.run(tensors, names.toSet()).use { result ->
          val info = ArrayList<Map<String, Any>>()
          for (n in names) {
            val value = result.get(n).get() as OnnxTensor
            val raw = value.byteBuffer
            val copy = direct(raw.remaining())
            copy.put(raw)
            copy.rewind()
            synchronized(h) { h.outputs[n] = copy }
            info.add(mapOf("name" to n, "type" to typeName(value.info.type),
              "dims" to value.info.shape.map { it.toDouble() }))
          }
          info
        }
      } finally {
        tensors.values.forEach { it.close() }
      }
    } }

    Function("ortTake") { id: Int, name: String ->
      val h = held(id)
      val buf = synchronized(h) { h.outputs.remove(name) } ?: throw IllegalStateException("No output $name")
      ArrayBuffer(buf)
    }

    Function("ortRelease") { id: Int ->
      sessions.remove(id)?.session?.close()
      Unit
    }

    // ---------------------------------------------------------------- after a crash
    // The last time Android closed the app for a reason other than the user (Android 11+), or null.
    // fresh: not reported before (markSeen records it as reported); onScreen: the app was in front.
    // Without this a crash or an out-of-memory close leaves no trace on the phone.
    Function("lastExit") { markSeen: Boolean ->
      if (Build.VERSION.SDK_INT < 30) return@Function null
      val ctx = appContext.reactContext ?: return@Function null
      val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val info = am.getHistoricalProcessExitReasons(ctx.packageName, 0, 1).firstOrNull() ?: return@Function null
      val reason = when (info.reason) {
        ApplicationExitInfo.REASON_LOW_MEMORY -> "the phone ran out of memory"
        ApplicationExitInfo.REASON_CRASH -> "a crash"
        ApplicationExitInfo.REASON_CRASH_NATIVE -> "a crash in native code"
        ApplicationExitInfo.REASON_ANR -> "it stopped responding"
        ApplicationExitInfo.REASON_SIGNALED -> "signal ${info.status}"
        ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE -> "it used too many resources"
        ApplicationExitInfo.REASON_OTHER -> "a system decision"
        else -> return@Function null
      }
      val prefs = ctx.getSharedPreferences("meiteilon", Context.MODE_PRIVATE)
      val fresh = prefs.getLong("lastExitSeen", 0L) < info.timestamp
      if (markSeen && fresh) prefs.edit().putLong("lastExitSeen", info.timestamp).apply()
      mapOf(
        "reason" to reason, "description" to (info.description ?: ""), "memoryMB" to (info.rss / 1024).toInt(),
        "onScreen" to (info.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE),
        "fresh" to fresh, "time" to info.timestamp.toDouble(),
      )
    }

    // ---------------------------------------------------------------- microphone
    Function("recPermitted") {
      val ctx = appContext.reactContext ?: return@Function false
      ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    }

    AsyncFunction("recStart") { promise: Promise -> work(promise) {
      recording = null
      recorder.start()
      recorder.rate
    } }

    AsyncFunction("recStop") { promise: Promise -> work(promise) {
      val samples = recorder.stop()
      recording = samples
      mapOf("rate" to recorder.rate, "samples" to samples.capacity() / 4)
    } }

    Function("recTake") {
      val buf = recording ?: direct(0)
      recording = null
      ArrayBuffer(buf)
    }

    // ---------------------------------------------------------------- speaker
    // wav: 16-bit mono PCM WAV with a 44-byte header (as the voice writes it). Resolves when it has played.
    Function("playStage") { wav: Uint8Array ->
      val bytes = ByteArray(wav.byteLength)
      wav.read(bytes, 0, wav.byteLength)
      staged = bytes
      Unit
    }

    AsyncFunction("playStaged") { promise: Promise -> work(promise) {
      val bytes = staged
      staged = null
      if (bytes == null || bytes.size <= 44) return@work null
      val head = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
      val rate = head.getInt(24)
      val pcm = ShortArray((bytes.size - 44) / 2)
      head.position(44)
      head.asShortBuffer().get(pcm)
      val t = AudioTrack.Builder()
        .setAudioAttributes(AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
          .build())
        .setAudioFormat(AudioFormat.Builder()
          .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
          .setSampleRate(rate)
          .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
          .build())
        .setTransferMode(AudioTrack.MODE_STATIC)
        .setBufferSizeInBytes(pcm.size * 2)
        .build()
      track = t
      try {
        t.write(pcm, 0, pcm.size)
        t.play()
        val limit = System.currentTimeMillis() + pcm.size * 1000L / rate + 1500
        while (track === t && t.playbackHeadPosition < pcm.size && System.currentTimeMillis() < limit) {
          Thread.sleep(30)
        }
      } finally {
        try { t.stop() } catch (_: Exception) {}
        t.release()
        if (track === t) track = null
      }
      null
    } }

    Function("stopPlayback") {
      track = null
      Unit
    }
  }
}
