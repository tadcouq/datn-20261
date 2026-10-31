import ExpoModulesCore
import ImageIO
import UIKit
import Vision

// OCR runs fully on device: the image is read from app storage and never uploaded.
public class VisionOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VisionOcr")

    AsyncFunction("recognizeText") { (uri: String, promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async {
        do {
          promise.resolve(try VisionOcrModule.recognize(uri: uri))
        } catch {
          promise.reject("ERR_VISION_OCR", error.localizedDescription)
        }
      }
    }
  }

  private static let preferredLanguages = ["vi-VT", "vi-VN", "en-US"]

  static func recognize(uri: String) throws -> [String: Any] {
    guard let url = URL(string: uri), url.isFileURL,
          let image = UIImage(contentsOfFile: url.path),
          let cgImage = image.cgImage else {
      throw NSError(domain: "VisionOcr", code: 1, userInfo: [NSLocalizedDescriptionKey: "Cannot read image"])
    }

    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    let supported = (try? request.supportedRecognitionLanguages()) ?? []
    let languages = preferredLanguages.filter { supported.contains($0) }
    if !languages.isEmpty {
      request.recognitionLanguages = languages
    }
    if #available(iOS 16.0, *) {
      request.automaticallyDetectsLanguage = languages.isEmpty
    }

    let handler = VNImageRequestHandler(
      cgImage: cgImage,
      orientation: CGImagePropertyOrientation(image.imageOrientation),
      options: [:]
    )
    try handler.perform([request])

    let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first }
    let text = lines.map { $0.string }.joined(separator: "\n")
    let confidence: Any = lines.isEmpty
      ? NSNull()
      : Double(lines.map { $0.confidence }.reduce(0, +)) / Double(lines.count)
    return ["text": text, "confidence": confidence]
  }
}

private extension CGImagePropertyOrientation {
  init(_ orientation: UIImage.Orientation) {
    switch orientation {
    case .up: self = .up
    case .upMirrored: self = .upMirrored
    case .down: self = .down
    case .downMirrored: self = .downMirrored
    case .left: self = .left
    case .leftMirrored: self = .leftMirrored
    case .right: self = .right
    case .rightMirrored: self = .rightMirrored
    @unknown default: self = .up
    }
  }
}
