Pod::Spec.new do |s|
  s.name           = 'VextrNativeCrypto'
  s.version        = '0.0.0'
  s.summary        = 'secp256k1 and AES-GCM for Vextr'
  s.homepage       = 'https://github.com/bitcoin-core/secp256k1'
  s.license        = { :type => 'MIT', :file => 'vendor/secp256k1/COPYING' }
  s.author         = 'Vextr'
  s.source         = { :path => '.' }
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files        = 'ios/*.swift', 'cpp/*.{h,c}'
  s.public_header_files = 'cpp/vextr_secp.h'
  # cpp/secp256k1_build.c includes these by relative path, so Xcode must not compile them on their own.
  s.preserve_paths      = 'vendor/**/*'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
