import ExpoModulesCore
#if canImport(FoundationModels)
import FoundationModels
#endif

// Card drafts from the Apple Intelligence on-device model: the source text never leaves the iPhone.
// The prompt is built in JS (src/domain/device-cards.ts); this module only checks availability and runs it.
public class AppleLlmModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AppleLlm")

    AsyncFunction("availability") { () -> [String: Any] in
      AppleLlmModule.availability()
    }

    AsyncFunction("generateCards") { (instructions: String, prompt: String, maxCards: Int, promise: Promise) in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        Task {
          do {
            promise.resolve(try await DeviceCardGenerator.generate(instructions: instructions, prompt: prompt, maxCards: maxCards))
          } catch let failure as DeviceCardFailure {
            promise.reject(failure.code, failure.message)
          } catch {
            promise.reject("APPLE_AI_FAILED", error.localizedDescription)
          }
        }
        return
      }
      #endif
      promise.reject("APPLE_AI_UNAVAILABLE", "Apple Intelligence requires iOS 26 or later")
    }
  }

  /// `reason` is null when available, otherwise one of osTooOld, deviceNotEligible,
  /// appleIntelligenceNotEnabled, modelNotReady, unknown.
  static func availability() -> [String: Any] {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      let model = SystemLanguageModel.default
      let vietnamese = model.supportsLocale(Locale(identifier: "vi_VN"))
      switch model.availability {
      case .available:
        return ["available": true, "reason": NSNull(), "supportsVietnamese": vietnamese]
      case .unavailable(.deviceNotEligible):
        return ["available": false, "reason": "deviceNotEligible", "supportsVietnamese": vietnamese]
      case .unavailable(.appleIntelligenceNotEnabled):
        return ["available": false, "reason": "appleIntelligenceNotEnabled", "supportsVietnamese": vietnamese]
      case .unavailable(.modelNotReady):
        return ["available": false, "reason": "modelNotReady", "supportsVietnamese": vietnamese]
      case .unavailable:
        return ["available": false, "reason": "unknown", "supportsVietnamese": vietnamese]
      }
    }
    #endif
    return ["available": false, "reason": "osTooOld", "supportsVietnamese": false]
  }
}

struct DeviceCardFailure: Error {
  let code: String
  let message: String
}

#if canImport(FoundationModels)
@available(iOS 26.0, *)
@Generable
struct GeneratedCard {
  @Guide(description: "Câu hỏi ngắn, tự đứng được.")
  var front: String
  @Guide(description: "Câu trả lời ngắn gọn, đúng theo nguồn.")
  var back: String
  @Guide(description: "Trích nguyên văn từ nguồn làm căn cứ.")
  var sourceQuote: String
}

@available(iOS 26.0, *)
@Generable
struct GeneratedCards {
  @Guide(description: "Tối đa 3 flashcard; rỗng nếu nguồn không đủ nội dung.", .maximumCount(3))
  var cards: [GeneratedCard]
}

@available(iOS 26.0, *)
enum DeviceCardGenerator {
  static func generate(instructions: String, prompt: String, maxCards: Int) async throws -> [String: Any] {
    guard case .available = SystemLanguageModel.default.availability else {
      throw DeviceCardFailure(code: "APPLE_AI_UNAVAILABLE", message: "Apple Intelligence is not available")
    }
    let session = LanguageModelSession(instructions: instructions)
    do {
      let response = try await session.respond(
        to: prompt,
        generating: GeneratedCards.self,
        options: GenerationOptions(temperature: 0.3)
      )
      let cards = response.content.cards.prefix(max(0, maxCards)).map { card in
        ["front": card.front, "back": card.back, "sourceQuote": card.sourceQuote]
      }
      return ["cards": Array(cards)]
    } catch let error as LanguageModelSession.GenerationError {
      throw failure(for: error)
    }
  }

  private static func failure(for error: LanguageModelSession.GenerationError) -> DeviceCardFailure {
    switch error {
    case .exceededContextWindowSize:
      return DeviceCardFailure(code: "APPLE_AI_CONTEXT_EXCEEDED", message: error.localizedDescription)
    case .guardrailViolation:
      return DeviceCardFailure(code: "APPLE_AI_GUARDRAIL", message: error.localizedDescription)
    case .unsupportedLanguageOrLocale:
      return DeviceCardFailure(code: "APPLE_AI_UNSUPPORTED_LANGUAGE", message: error.localizedDescription)
    case .assetsUnavailable:
      return DeviceCardFailure(code: "APPLE_AI_UNAVAILABLE", message: error.localizedDescription)
    default:
      return DeviceCardFailure(code: "APPLE_AI_FAILED", message: error.localizedDescription)
    }
  }
}
#endif
