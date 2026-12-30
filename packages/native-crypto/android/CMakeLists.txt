cmake_minimum_required(VERSION 3.22.1)
project(vextr_crypto C)

add_library(vextr_crypto SHARED
  ../cpp/secp256k1_build.c
  ../cpp/vextr_secp.c
  src/main/cpp/jni.c
)

target_compile_definitions(vextr_crypto PRIVATE SECP256K1_NO_API_VISIBILITY_ATTRIBUTES)
target_compile_options(vextr_crypto PRIVATE -fvisibility=hidden -ffunction-sections)
target_link_options(vextr_crypto PRIVATE -Wl,--gc-sections)
