#import "MLOrtSession.h"

#include <memory>
#include <string>
#include <vector>

#include "onnxruntime_cxx_api.h"

static Ort::Env &SharedEnv() {
  // ONNX Runtime reports usage telemetry by default; MeiteiLon keeps
  // everything on the phone, so it is switched off as soon as the env exists.
  static Ort::Env *env = [] {
    auto *e = new Ort::Env(ORT_LOGGING_LEVEL_WARNING, "meiteilon");
    try { e->DisableTelemetryEvents(); } catch (...) {}
    return e;
  }();
  return *env;
}

static NSError *MakeError(const char *message) {
  NSString *text = message ? [NSString stringWithUTF8String:message] : @"ONNX Runtime error";
  return [NSError errorWithDomain:@"MeiteilonNative" code:1 userInfo:@{NSLocalizedDescriptionKey : text ?: @"ONNX Runtime error"}];
}

static ONNXTensorElementDataType ElementType(NSString *name, size_t *size) {
  if ([name isEqualToString:@"float32"]) { *size = 4; return ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT; }
  if ([name isEqualToString:@"int64"]) { *size = 8; return ONNX_TENSOR_ELEMENT_DATA_TYPE_INT64; }
  if ([name isEqualToString:@"int32"]) { *size = 4; return ONNX_TENSOR_ELEMENT_DATA_TYPE_INT32; }
  if ([name isEqualToString:@"bool"]) { *size = 1; return ONNX_TENSOR_ELEMENT_DATA_TYPE_BOOL; }
  if ([name isEqualToString:@"uint8"]) { *size = 1; return ONNX_TENSOR_ELEMENT_DATA_TYPE_UINT8; }
  *size = 0;
  return ONNX_TENSOR_ELEMENT_DATA_TYPE_UNDEFINED;
}

static NSString *ElementName(ONNXTensorElementDataType type, size_t *size) {
  switch (type) {
    case ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT: *size = 4; return @"float32";
    case ONNX_TENSOR_ELEMENT_DATA_TYPE_INT64: *size = 8; return @"int64";
    case ONNX_TENSOR_ELEMENT_DATA_TYPE_INT32: *size = 4; return @"int32";
    case ONNX_TENSOR_ELEMENT_DATA_TYPE_BOOL: *size = 1; return @"bool";
    case ONNX_TENSOR_ELEMENT_DATA_TYPE_UINT8: *size = 1; return @"uint8";
    default: *size = 0; return @"unsupported";
  }
}

@implementation MLOrtTensor
@end

@implementation MLOrtSession {
  std::unique_ptr<Ort::Session> _session;
  NSArray<NSString *> *_inputNames;
  NSArray<NSString *> *_outputNames;
}

- (nullable instancetype)initWithPath:(NSString *)path threads:(int)threads error:(NSError **)error {
  if ((self = [super init])) {
    try {
      Ort::SessionOptions options;
      options.SetIntraOpNumThreads(threads);
      options.SetGraphOptimizationLevel(GraphOptimizationLevel::ORT_ENABLE_ALL);
      _session = std::make_unique<Ort::Session>(SharedEnv(), path.UTF8String, options);
      Ort::AllocatorWithDefaultOptions allocator;
      NSMutableArray<NSString *> *inputs = [NSMutableArray array];
      for (size_t i = 0; i < _session->GetInputCount(); i++) {
        auto name = _session->GetInputNameAllocated(i, allocator);
        [inputs addObject:[NSString stringWithUTF8String:name.get()]];
      }
      NSMutableArray<NSString *> *outputs = [NSMutableArray array];
      for (size_t i = 0; i < _session->GetOutputCount(); i++) {
        auto name = _session->GetOutputNameAllocated(i, allocator);
        [outputs addObject:[NSString stringWithUTF8String:name.get()]];
      }
      _inputNames = inputs;
      _outputNames = outputs;
    } catch (const std::exception &e) {
      if (error) *error = MakeError(e.what());
      return nil;
    }
  }
  return self;
}

- (NSArray<NSString *> *)inputNames { return _inputNames; }
- (NSArray<NSString *> *)outputNames { return _outputNames; }

- (nullable NSArray<MLOrtTensor *> *)runWithNames:(NSArray<NSString *> *)names
                                            types:(NSArray<NSString *> *)types
                                           shapes:(NSArray<NSArray<NSNumber *> *> *)shapes
                                            datas:(NSArray<NSData *> *)datas
                                          outputs:(NSArray<NSString *> *)outputs
                                            error:(NSError **)error {
  try {
    Ort::MemoryInfo memory = Ort::MemoryInfo::CreateCpu(OrtArenaAllocator, OrtMemTypeDefault);
    std::vector<std::string> inputNames;
    std::vector<Ort::Value> inputValues;
    for (NSUInteger i = 0; i < names.count; i++) {
      size_t elementSize = 0;
      ONNXTensorElementDataType type = ElementType(types[i], &elementSize);
      if (elementSize == 0) {
        if (error) *error = MakeError("unsupported input tensor type");
        return nil;
      }
      std::vector<int64_t> shape;
      for (NSNumber *d in shapes[i]) shape.push_back(d.longLongValue);
      NSData *data = datas[i];
      inputValues.push_back(Ort::Value::CreateTensor(memory, (void *)data.bytes, data.length, shape.data(),
                                                     shape.size(), type));
      inputNames.push_back(std::string(names[i].UTF8String));
    }
    std::vector<std::string> outputNames;
    for (NSString *n in outputs) outputNames.push_back(std::string(n.UTF8String));
    std::vector<const char *> inputPtrs, outputPtrs;
    for (auto &n : inputNames) inputPtrs.push_back(n.c_str());
    for (auto &n : outputNames) outputPtrs.push_back(n.c_str());

    auto results = _session->Run(Ort::RunOptions{nullptr}, inputPtrs.data(), inputValues.data(), inputValues.size(),
                                 outputPtrs.data(), outputPtrs.size());

    NSMutableArray<MLOrtTensor *> *out = [NSMutableArray array];
    for (size_t i = 0; i < results.size(); i++) {
      auto info = results[i].GetTensorTypeAndShapeInfo();
      size_t elementSize = 0;
      NSString *typeName = ElementName(info.GetElementType(), &elementSize);
      if (elementSize == 0) {
        if (error) *error = MakeError("unsupported output tensor type");
        return nil;
      }
      NSMutableArray<NSNumber *> *shape = [NSMutableArray array];
      for (int64_t d : info.GetShape()) [shape addObject:@(d)];
      size_t count = info.GetElementCount();
      MLOrtTensor *t = [MLOrtTensor new];
      t.name = outputs[i];
      t.type = typeName;
      t.shape = shape;
      t.data = [NSData dataWithBytes:results[i].GetTensorRawData() length:count * elementSize];
      [out addObject:t];
    }
    return out;
  } catch (const std::exception &e) {
    if (error) *error = MakeError(e.what());
    return nil;
  }
}

@end
