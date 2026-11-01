Pod::Spec.new do |s|
  s.name           = 'AppleLlm'
  s.version        = '1.0.0'
  s.summary        = 'Flashcard drafts with the Apple Intelligence on-device model for StudySnap'
  s.description    = s.summary
  s.author         = 'StudySnap'
  s.homepage       = 'https://github.com/tadcouq/datn-20261'
  s.license        = { :type => 'UNLICENSED' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # FoundationModels exists from iOS 26; weak linking keeps the app launching on older iOS.
  s.weak_frameworks = 'FoundationModels'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES'
  }

  s.source_files = '**/*.{h,m,swift}'
end
