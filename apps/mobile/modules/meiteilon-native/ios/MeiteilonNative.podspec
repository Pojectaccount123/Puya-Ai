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
  # ONNX Runtime's C/C++ API (the same pod onnxruntime-react-native builds on)
  s.dependency 'onnxruntime-c', '1.30.0'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++17',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
  s.public_header_files = "MLOrtSession.h"
end
