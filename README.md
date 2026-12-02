# EchoGuard — Was that really them?

Free, private check for **AI-cloned voice scam calls**. Record or upload a suspicious call, and EchoGuard tells you in seconds how likely it is to be a cloned voice, whether the caller is using scam pressure tactics, and what to do next.

**Why:** the FBI's 2025 Internet Crime Report counted ~$893M in AI-enabled scam losses in the US alone; one in four Americans say they received a deepfake voice call in the past year. Existing detectors (Pindrop, Reality Defender, Hiya) are built for banks and carriers, not for the grandmother who gets the call.

## What it does
1. **Voice** – on-device deepfake-voice detector (wav2vec2 ONNX model via Transformers.js) + acoustic forensic cues.
2. **Words** – transparent scam-pressure analysis (urgency, secrecy, gift cards/crypto, fake emergencies…). Every flag shows the phrase that triggered it.
3. **Family code** – generate a spoken safe-phrase relatives agree on; a cloned voice can't know it.

Combined into one risk meter and three plain-language next steps.

## Privacy
Audio is decoded and analysed **inside your browser**. Nothing is uploaded; there is no server.

## Tech
Vite · Three.js (3D scene) · Transformers.js / ONNX Runtime Web · Web Audio API · MediaRecorder. Model: [`ai8shiro/deepfake-audio-wav2vec2-ONNX`](https://huggingface.co/ai8shiro/deepfake-audio-wav2vec2-ONNX) (MIT).

## Honest limits
Detection is probabilistic and can be wrong, especially on noisy phone-line audio or new voice-cloning systems. EchoGuard is an indicator, not proof — always confirm by calling back on a known number. If the model cannot load (offline), the app falls back to a basic acoustic check and says so.

## Run
```bash
npm ci --ignore-scripts && npm run dev
```
