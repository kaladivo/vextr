Pod::Spec.new do |s|
  s.name           = 'VextrNativeCrypto'
  s.version        = '0.0.0'
  s.summary        = 'secp256k1, ristretto255 and AES-GCM for Vextr'
  s.homepage       = 'https://github.com/bitcoin-core/secp256k1'
  s.license        = { :type => 'MIT', :file => 'vendor/secp256k1/COPYING' }
  s.author         = 'Vextr'
  s.source         = { :path => '.' }
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files        = 'ios/*.swift', 'cpp/*.{h,c}'
  s.public_header_files = 'cpp/vextr_*.h'
  # cpp/*_build.c include these by relative path, so Xcode must not compile them on their own.
  s.preserve_paths      = 'vendor/**/*'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    # React Native has headers with the same names as libsodium. These two lines keep them out.
    'USE_HEADERMAP' => 'NO',
    'USER_HEADER_SEARCH_PATHS' => '"$(PODS_TARGET_SRCROOT)/vendor/libsodium/src/libsodium/include/sodium"',
    # As libsodium builds itself.
    'OTHER_CFLAGS' => '$(inherited) -fno-strict-aliasing -fwrapv'
  }
end
