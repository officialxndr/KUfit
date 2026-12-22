Pod::Spec.new do |s|
  s.name           = 'HaleAppleAi'
  s.version        = '1.0.0'
  s.summary        = 'Apple Intelligence (Foundation Models) for Hale'
  s.description    = 'Reads nutrition labels and meal photos with the model built into the iPhone.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # iOS 26 and later only. Weak, so the app still opens on older iPhones.
  s.weak_frameworks = 'FoundationModels'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
