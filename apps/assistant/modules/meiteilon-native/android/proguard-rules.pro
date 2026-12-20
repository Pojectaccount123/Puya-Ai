# ONNX Runtime's native code finds its Java classes (OrtException, TensorInfo,
# OrtSession$Result, ...) by name, so the release minifier must not rename them.
-keep class ai.onnxruntime.** { *; }
