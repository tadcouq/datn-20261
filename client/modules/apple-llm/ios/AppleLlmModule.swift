import ExpoModulesCore
#if canImport(FoundationModels)
import FoundationModels
#endif

// Card drafts from Apple Intelligence, run by the iPhone. `runtime` picks the model:
// "onDevice" keeps the source text on the iPhone; "pcc" sends it to Apple's Private Cloud Compute
// (iOS 27+, needs the PCC entitlement on the app). The prompt is built in JS (src/domain/device-cards.ts);
// this module only checks availability and runs it.
public class AppleLlmModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AppleLlm")

    AsyncFunction("availability") { (runtime: String, promise: Promise) in
      Task {
        promise.resolve(await AppleLlmModule.availability(runtime: runtime))
      }
    }

    AsyncFunction("generateCards") { (runtime: String, instructions: String, prompt: String, maxCards: Int, promise: Promise) in
      #if canImport(FoundationModels)
      if runtime == "pcc" {
        if #available(iOS 27.0, *) {
          Task {
            do {
              promise.resolve(try await PccCardGenerator.generate(instructions: instructions, prompt: prompt, maxCards: maxCards))
            } catch let failure as DeviceCardFailure {
              promise.reject(failure.code, failure.message)
            } catch {
              promise.reject("APPLE_AI_FAILED", error.localizedDescription)
            }
          }
          return
        }
        promise.reject("APPLE_AI_UNAVAILABLE", "Private Cloud Compute requires iOS 27 or later")
        return
      }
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
  /// appleIntelligenceNotEnabled, modelNotReady, systemNotReady, unknown.
  static func availability(runtime: String) async -> [String: Any] {
    #if canImport(FoundationModels)
    if runtime == "pcc" {
      if #available(iOS 27.0, *) {
        return await PccCardGenerator.availability()
      }
      return ["available": false, "reason": "osTooOld", "supportsVietnamese": false]
    }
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
      return cardsResult(response.content, maxCards: maxCards)
    } catch let error as LanguageModelSession.GenerationError {
      throw failure(for: error)
    }
  }

  static func cardsResult(_ content: GeneratedCards, maxCards: Int) -> [String: Any] {
    let cards = content.cards.prefix(max(0, maxCards)).map { card in
      ["front": card.front, "back": card.back, "sourceQuote": card.sourceQuote]
    }
    return ["cards": Array(cards)]
  }

  static func failure(for error: LanguageModelSession.GenerationError) -> DeviceCardFailure {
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

/// Apple Foundation Models on Private Cloud Compute: larger context, same @Generable output.
/// Requires the managed PCC entitlement; without it the system reports the model unavailable
/// or fails the request, which surfaces as APPLE_AI_UNAVAILABLE / APPLE_PCC_UNAVAILABLE.
@available(iOS 27.0, *)
enum PccCardGenerator {
  static func availability() async -> [String: Any] {
    let model = PrivateCloudComputeLanguageModel()
    switch model.availability {
    case .available:
      let vietnamese = (try? await model.supportsLocale(Locale(identifier: "vi_VN"))) ?? false
      return ["available": true, "reason": NSNull(), "supportsVietnamese": vietnamese]
    case .unavailable(.deviceNotEligible):
      return ["available": false, "reason": "deviceNotEligible", "supportsVietnamese": false]
    case .unavailable(.systemNotReady):
      return ["available": false, "reason": "systemNotReady", "supportsVietnamese": false]
    case .unavailable:
      return ["available": false, "reason": "unknown", "supportsVietnamese": false]
    }
  }

  static func generate(instructions: String, prompt: String, maxCards: Int) async throws -> [String: Any] {
    let model = PrivateCloudComputeLanguageModel()
    guard model.isAvailable else {
      throw DeviceCardFailure(code: "APPLE_AI_UNAVAILABLE", message: "Private Cloud Compute is not available")
    }
    let session = LanguageModelSession(model: model, instructions: instructions)
    do {
      let response = try await session.respond(
        to: prompt,
        generating: GeneratedCards.self,
        options: GenerationOptions(temperature: 0.3)
      )
      return DeviceCardGenerator.cardsResult(response.content, maxCards: maxCards)
    } catch let error as PrivateCloudComputeLanguageModel.Error {
      throw failure(for: error)
    } catch let error as LanguageModelError {
      throw failure(for: error)
    } catch let error as LanguageModelSession.GenerationError {
      throw DeviceCardGenerator.failure(for: error)
    }
  }

  private static func failure(for error: PrivateCloudComputeLanguageModel.Error) -> DeviceCardFailure {
    switch error {
    case .quotaLimitReached(let quota):
      let reset = quota.resetDate.map { " resetDate=\(ISO8601DateFormatter().string(from: $0))" } ?? ""
      return DeviceCardFailure(code: "APPLE_PCC_QUOTA", message: error.localizedDescription + reset)
    case .networkFailure, .serviceUnavailable:
      return DeviceCardFailure(code: "APPLE_PCC_UNAVAILABLE", message: error.localizedDescription)
    @unknown default:
      return DeviceCardFailure(code: "APPLE_AI_FAILED", message: error.localizedDescription)
    }
  }

  private static func failure(for error: LanguageModelError) -> DeviceCardFailure {
    switch error {
    case .contextSizeExceeded:
      return DeviceCardFailure(code: "APPLE_AI_CONTEXT_EXCEEDED", message: error.localizedDescription)
    case .guardrailViolation, .refusal:
      return DeviceCardFailure(code: "APPLE_AI_GUARDRAIL", message: error.localizedDescription)
    case .unsupportedLanguageOrLocale:
      return DeviceCardFailure(code: "APPLE_AI_UNSUPPORTED_LANGUAGE", message: error.localizedDescription)
    case .rateLimited:
      return DeviceCardFailure(code: "APPLE_PCC_QUOTA", message: error.localizedDescription)
    case .timeout:
      return DeviceCardFailure(code: "APPLE_PCC_UNAVAILABLE", message: error.localizedDescription)
    default:
      return DeviceCardFailure(code: "APPLE_AI_FAILED", message: error.localizedDescription)
    }
  }
}
#endif
