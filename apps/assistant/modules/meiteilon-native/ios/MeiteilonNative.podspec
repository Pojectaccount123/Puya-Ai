# ONNX Runtime's CocoaPods download host no longer works, so the framework
# comes from Microsoft's NuGet package instead (see fetch-onnxruntime.sh).
unless File.directory?(File.join(__dir__, 'vendor', 'onnxruntime.xcframework'))
  system('sh', File.join(__dir__, 'fetch-onnxruntime.sh')) or raise 'Could not download ONNX Runtime for iOS'
end

Pod::Spec.new do |s|
  s.name           = 'MeiteilonNative'
  s.version        = '0.1.0'
  s.summary        = 'On-device speech models and audio for MeiteiLon'
  s.description    = 'ONNX Runtime sessions for the MeiteiLon speech recogniser and voice, plus microphone and speaker.'
  s.author         = 'chingkheinganba231005'
  s.homepage       = 'https://github.com/chingkheinganba231005/Meitei-Mayek-LLM'
  s.license        = 'MIT'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'

  s.dependency 'ExpoModulesCore'
  s.vendored_frameworks = 'vendor/onnxruntime.xcframework'
  s.libraries = 'c++'
  s.frameworks = 'Foundation', 'UIKit'
  s.weak_frameworks = 'CoreML'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++17',
    'HEADER_SEARCH_PATHS' => '"$(PODS_TARGET_SRCROOT)/vendor/include"',
  }

  s.source_files = "*.{h,m,mm,swift}"
  s.preserve_paths = "fetch-onnxruntime.sh", "vendor/LICENSE", "vendor/ThirdPartyNotices.txt"
  s.public_header_files = "MLOrtSession.h"
end
