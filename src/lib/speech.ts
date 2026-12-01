export function speakHindiWelcome(fullName: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel(); // Stop any ongoing speech

    // Extract first name or clean display name
    const rawName = fullName.trim().split(' ')[0] || 'User';
    const cleanName = rawName.replace(/[^a-zA-Z\u0900-\u097F]/g, '');

    const message = `${cleanName}, aapki ID confirm ho gayi hai. RIKZEN SAFE mein aapka swagat hai.`;
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = 'hi-IN';
    utterance.rate = 0.95;
    utterance.pitch = 1.0;

    const voices = synth.getVoices();
    const hindiVoice = voices.find(
      (v) => v.lang.toLowerCase().includes('hi') || v.lang.toLowerCase().includes('in')
    );
    if (hindiVoice) {
      utterance.voice = hindiVoice;
    }

    synth.speak(utterance);
  } catch {
    // Non-blocking speech synthesis error handling
  }
}
