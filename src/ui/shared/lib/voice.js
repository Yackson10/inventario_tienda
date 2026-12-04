import { APP_CONFIG } from '../../../config.js';
import { t } from '../strings/index.js';

const STORAGE_KEY = APP_CONFIG.storageKeys.sound;
const LANG = APP_CONFIG.speechLang;

/**
 * Voz de la aplicación (síntesis de voz del navegador).
 * Pensada para personas que no leen: todo lo importante se puede oír.
 * Si el navegador no soporta voz, `say()` simplemente no hace nada.
 */
export class Voice {
  #enabled;
  #voice = null;
  #synth = globalThis.speechSynthesis ?? null;
  #Recognition = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition ?? null;

  constructor() {
    this.#enabled = readEnabled();
    if (this.#synth) {
      this.#pickVoice();
      this.#synth.addEventListener?.('voiceschanged', () => this.#pickVoice());
    }
  }

  get enabled() {
    return this.#enabled;
  }

  /** ¿El navegador puede reconocer voz? (Chrome y Edge sí; Firefox no). */
  get canListen() {
    return this.#Recognition !== null;
  }

  /**
   * Escucha una frase y devuelve el texto reconocido.
   * @returns {Promise<string>} Cadena vacía si no se entendió nada.
   */
  listen() {
    if (!this.#Recognition) return Promise.resolve('');
    this.#synth?.cancel();

    return new Promise((resolve, reject) => {
      const recognition = new this.#Recognition();
      recognition.lang = LANG;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      let transcript = '';
      recognition.addEventListener('result', (event) => {
        transcript = event.results[0]?.[0]?.transcript ?? '';
      });
      recognition.addEventListener('error', (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') resolve('');
        else reject(new Error(t('common.errors.speechRecognition', { error: event.error })));
      });
      recognition.addEventListener('end', () => resolve(transcript.trim()));
      recognition.start();
    });
  }

  toggle() {
    this.#enabled = !this.#enabled;
    try {
      localStorage.setItem(STORAGE_KEY, this.#enabled ? '1' : '0');
    } catch {
      // Sin almacenamiento: la preferencia dura solo esta sesión.
    }
    if (this.#enabled) this.say(t('voice.soundOn'));
    else this.#synth?.cancel();
    return this.#enabled;
  }

  /** Dice un texto, interrumpiendo lo que se estuviera diciendo. */
  say(text) {
    if (!this.#enabled || !this.#synth || !text) return;
    this.#synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = LANG;
    utterance.rate = 0.95;
    if (this.#voice) utterance.voice = this.#voice;
    this.#synth.speak(utterance);
  }

  #pickVoice() {
    const voices = this.#synth.getVoices();
    this.#voice = voices.find((v) => v.lang === LANG)
      ?? voices.find((v) => v.lang.startsWith('es-') && v.lang !== 'es-ES')
      ?? voices.find((v) => v.lang.startsWith('es'))
      ?? null;
  }
}

function readEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}
