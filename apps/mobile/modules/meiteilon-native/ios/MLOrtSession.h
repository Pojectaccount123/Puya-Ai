// A small Objective-C face on ONNX Runtime's C++ API, so the Swift module never sees C++.

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

@interface MLOrtTensor : NSObject
@property(nonatomic, copy) NSString *name;
@property(nonatomic, copy) NSString *type;             // "float32", "int64", "int32", "bool", "uint8"
@property(nonatomic, copy) NSArray<NSNumber *> *shape;
@property(nonatomic, strong) NSData *data;             // raw little-endian elements
@end

@interface MLOrtSession : NSObject
@property(nonatomic, readonly) NSArray<NSString *> *inputNames;
@property(nonatomic, readonly) NSArray<NSString *> *outputNames;

- (nullable instancetype)initWithPath:(NSString *)path threads:(int)threads error:(NSError **)error;

- (nullable NSArray<MLOrtTensor *> *)runWithNames:(NSArray<NSString *> *)names
                                            types:(NSArray<NSString *> *)types
                                           shapes:(NSArray<NSArray<NSNumber *> *> *)shapes
                                            datas:(NSArray<NSData *> *)datas
                                          outputs:(NSArray<NSString *> *)outputs
                                            error:(NSError **)error;
@end

NS_ASSUME_NONNULL_END
