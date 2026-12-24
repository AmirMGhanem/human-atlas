import AVFoundation
import Capacitor

/// Says a name out loud for the web app (app/speech.ts), with the voices that come with iOS: on the phone, offline.
/// It is only ever asked for by a tap, so it is also heard when the silent switch is on; other audio is turned down
/// for that moment and comes back after. Main queue only.
@objc(SpeechPlugin)
class SpeechPlugin: CAPPlugin, CAPBridgedPlugin, AVSpeechSynthesizerDelegate {
    let identifier = "SpeechPlugin"
    let jsName = "Speech"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "languages", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private lazy var synthesizer: AVSpeechSynthesizer = {
        let synthesizer = AVSpeechSynthesizer()
        synthesizer.delegate = self
        return synthesizer
    }()
    /// What is being said, and the call that waits for its end.
    private var current: (utterance: AVSpeechUtterance, call: CAPPluginCall)?

    /// The languages there is a voice for, as two letters: ["en", "he", ...].
    @objc func languages(_ call: CAPPluginCall) {
        DispatchQueue.global(qos: .userInitiated).async {
            let codes = Set(AVSpeechSynthesisVoice.speechVoices().map { String($0.language.prefix(2)) })
            call.resolve(["languages": codes.sorted()])
        }
    }

    /// Resolves when it has been said ("finished": true) or was cut short.
    @objc func speak(_ call: CAPPluginCall) {
        guard let text = call.getString("text"), let language = call.getString("language") else { call.reject("missing text"); return }
        let slow = call.getBool("slow") ?? false
        DispatchQueue.main.async {
            guard let voice = SpeechPlugin.voice(for: language) else { call.reject("no voice"); return }
            let utterance = AVSpeechUtterance(string: text)
            utterance.voice = voice
            // On a scale where 0.5 is ordinary speech: a little calmer than that, and about 60% longer when slow.
            utterance.rate = slow ? 0.05 : 0.44
            let before = self.current
            self.current = (utterance, call)
            before?.call.resolve(["finished": false])
            if self.synthesizer.isSpeaking { self.synthesizer.stopSpeaking(at: .immediate) }
            let session = AVAudioSession.sharedInstance()
            try? session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
            try? session.setActive(true)
            self.synthesizer.speak(utterance)
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let current = self.current { self.end(current.utterance, finished: false) }
            if self.synthesizer.isSpeaking { self.synthesizer.stopSpeaking(at: .immediate) }
            call.resolve()
        }
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { self.end(utterance, finished: true) }
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { self.end(utterance, finished: false) }
    }

    /// Nothing happens for a name that another one has already replaced.
    private func end(_ utterance: AVSpeechUtterance, finished: Bool) {
        guard let current = current, current.utterance === utterance else { return }
        self.current = nil
        current.call.resolve(["finished": finished])
        // A moment later, so that a second tap doesn't make other audio go up and down.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
            guard self.current == nil else { return }
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
    }

    /// The accent the person uses (British or American English, for example), else the usual one. A better voice they
    /// downloaded in Settings comes first; otherwise the one iOS picks, which is never one of its novelty voices.
    private static func voice(for language: String) -> AVSpeechSynthesisVoice? {
        let usual = ["en": "en-US", "es": "es-ES", "pt": "pt-BR", "fr": "fr-FR", "de": "de-DE", "it": "it-IT", "ru": "ru-RU",
                     "tr": "tr-TR", "ar": "ar-001", "he": "he-IL", "zh": "zh-CN", "ja": "ja-JP"]
        // Mandarin only: Cantonese and Taiwanese voices read Simplified Chinese terms differently.
        let own = language == "zh" ? [] : Locale.preferredLanguages.filter { $0.hasPrefix(language + "-") }
        let voices = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix(language) && !novelty($0) }
        for tag in own + [usual[language] ?? language] {
            if let better = voices.filter({ $0.language == tag && $0.quality.rawValue > AVSpeechSynthesisVoiceQuality.default.rawValue })
                .max(by: { $0.quality.rawValue < $1.quality.rawValue }) { return better }
            if let normal = AVSpeechSynthesisVoice(language: tag), normal.language.hasPrefix(language) { return normal }
        }
        return voices.first
    }

    private static func novelty(_ voice: AVSpeechSynthesisVoice) -> Bool {
        if #available(iOS 17.0, *) { return voice.voiceTraits.contains(.isNoveltyVoice) }
        return false
    }
}
