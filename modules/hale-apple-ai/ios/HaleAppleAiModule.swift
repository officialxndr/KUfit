import ExpoModulesCore
import Foundation
import Vision
#if canImport(FoundationModels)
import FoundationModels
#endif

/// Bridge to the model built into iPhones with Apple Intelligence. The JS side
/// (`src/lib/llm/appleAi.ts`) owns every prompt and field.
///
/// iOS 26: the model only takes text, so labels go through Vision's document reader first.
/// iOS 27 (built with Xcode 27, Swift 6.4): it can look at the photo itself.
public class HaleAppleAiModule: Module {
  public func definition() -> ModuleDefinition {
    Name("HaleAppleAi")

    Function("status") { () -> [String: Any] in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        return ["state": AppleModel.state(), "photos": AppleModel.canSeePhotos()]
      }
      #endif
      return ["state": "unsupported", "photos": false]
    }

    AsyncFunction("readLines") { (imageUri: String) async throws -> [[String: Any]] in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        return try await AppleModel.readLines(imageUri)
      }
      #endif
      throw problem("This iPhone can’t do that. It needs iOS 26.")
    }

    AsyncFunction("ask") { (instructions: String, prompt: String, imageUri: String?, fields: [[String: String]]) async throws -> String in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        do {
          return try await AppleModel.ask(instructions: instructions, prompt: prompt, imageUri: imageUri, fields: fields)
        } catch {
          throw problem(AppleModel.explain(error))
        }
      }
      #endif
      throw problem("This iPhone can’t do that. It needs iOS 26.")
    }
  }
}

private func problem(_ text: String) -> Exception {
  Exception(name: "HaleAppleAi", description: text, code: "ERR_APPLE_AI")
}

private func fileURL(_ uri: String) -> URL {
  if let url = URL(string: uri), url.isFileURL { return url }
  return URL(fileURLWithPath: uri)
}

#if canImport(FoundationModels)
@available(iOS 26.0, *)
private enum AppleModel {
  static func state() -> String {
    switch SystemLanguageModel.default.availability {
    case .available:
      return "ready"
    case .unavailable(let reason):
      switch reason {
      case .appleIntelligenceNotEnabled: return "off"
      case .modelNotReady: return "downloading"
      case .deviceNotEligible: return "unsupported"
      @unknown default: return "unsupported"
      }
    @unknown default:
      return "unsupported"
    }
  }

  static func canSeePhotos() -> Bool {
    #if compiler(>=6.4)
    if #available(iOS 27.0, *) {
      return SystemLanguageModel.default.capabilities.contains(.vision)
    }
    #endif
    return false
  }

  static func readLines(_ uri: String) async throws -> [[String: Any]] {
    let data = try Data(contentsOf: fileURL(uri))
    let found = try await RecognizeDocumentsRequest().perform(on: data)
    var lines: [[String: Any]] = []
    for item in found {
      for line in item.document.text.lines {
        guard let text = line.topCandidates(1).first?.string else { continue }
        let box = line.boundingBox
        // Vision counts up from the bottom left. JS expects the top left.
        lines.append([
          "text": text,
          "x": Double(box.origin.x),
          "y": Double(1 - box.origin.y - box.height),
          "w": Double(box.width),
          "h": Double(box.height),
        ])
      }
    }
    return lines
  }

  static func ask(instructions: String, prompt: String, imageUri: String?, fields: [[String: String]]) async throws -> String {
    let answer = try schema(fields)
    let session = LanguageModelSession(instructions: { instructions })
    // Greedy: the same label should give the same numbers every time.
    let options = GenerationOptions(sampling: .greedy, temperature: nil, maximumResponseTokens: 800)

    if let imageUri {
      #if compiler(>=6.4)
      if #available(iOS 27.0, *) {
        let photo = fileURL(imageUri)
        let reply = try await session.respond(schema: answer, includeSchemaInPrompt: true, options: options) {
          prompt
          Attachment(imageURL: photo)
        }
        return reply.content.jsonString
      }
      #endif
      throw problem("Looking at photos needs iOS 27.")
    }

    let reply = try await session.respond(schema: answer, includeSchemaInPrompt: true, options: options) {
      prompt
    }
    return reply.content.jsonString
  }

  /// Built at run time, so JS can change the fields. All optional: a missing line on a label is normal.
  private static func schema(_ fields: [[String: String]]) throws -> GenerationSchema {
    let properties = fields.map { field in
      DynamicGenerationSchema.Property(
        name: field["name"] ?? "",
        description: field["about"],
        schema: field["kind"] == "text"
          ? DynamicGenerationSchema(type: String.self)
          : DynamicGenerationSchema(type: Double.self),
        isOptional: true
      )
    }
    let root = DynamicGenerationSchema(name: "Answer", description: nil, properties: properties)
    return try GenerationSchema(root: root, dependencies: [])
  }

  static func explain(_ error: Error) -> String {
    if let own = error as? Exception { return own.description }
    #if compiler(>=6.4)
    if #available(iOS 27.0, *), let e = error as? LanguageModelError {
      switch e {
      case .contextSizeExceeded: return "There was too much text in the photo. Get closer to the label."
      case .rateLimited: return "Apple Intelligence is busy. Try again in a moment."
      case .refusal, .guardrailViolation: return "Apple Intelligence wouldn’t answer for this photo."
      case .timeout: return "Apple Intelligence took too long."
      case .unsupportedLanguageOrLocale: return "Apple Intelligence doesn’t know this language yet."
      default: return e.localizedDescription
      }
    }
    #endif
    if let e = error as? LanguageModelSession.GenerationError {
      switch e {
      case .exceededContextWindowSize: return "There was too much text in the photo. Get closer to the label."
      case .rateLimited, .concurrentRequests: return "Apple Intelligence is busy. Try again in a moment."
      case .refusal, .guardrailViolation: return "Apple Intelligence wouldn’t answer for this photo."
      case .assetsUnavailable: return "Apple Intelligence isn’t ready on this iPhone yet."
      case .unsupportedLanguageOrLocale: return "Apple Intelligence doesn’t know this language yet."
      default: return e.localizedDescription
      }
    }
    return error.localizedDescription
  }
}
#endif
