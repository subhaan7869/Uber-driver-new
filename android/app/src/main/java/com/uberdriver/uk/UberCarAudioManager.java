package com.uberdriver.uk;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Native Android Auto guidance audio & UK Text-to-Speech manager.
 * Requests transient navigation audio focus so car music ducks cleanly during dispatch chimes and turn prompts.
 */
public final class UberCarAudioManager {

    private static final ExecutorService AUDIO_EXEC = Executors.newSingleThreadExecutor();
    private static final Object LOCK = new Object();

    private static TextToSpeech tts;
    private static boolean ttsReady = false;
    private static boolean ttsInitializing = false;
    private static AudioManager audioManager;
    private static AudioFocusRequest activeFocusRequest;

    private UberCarAudioManager() {}

    public static void init(Context context) {
        if (context == null) return;
        final Context appCtx = context.getApplicationContext();
        synchronized (LOCK) {
            if (audioManager == null) {
                audioManager = (AudioManager) appCtx.getSystemService(Context.AUDIO_SERVICE);
            }
            if (tts != null || ttsInitializing) return;
            ttsInitializing = true;
        }

        try {
            tts = new TextToSpeech(appCtx, status -> {
                synchronized (LOCK) {
                    ttsInitializing = false;
                    if (status == TextToSpeech.SUCCESS && tts != null) {
                        int res = tts.setLanguage(Locale.UK);
                        if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                            tts.setLanguage(Locale.ENGLISH);
                        }
                        tts.setSpeechRate(1.04f);
                        tts.setAudioAttributes(
                            new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                .build()
                        );
                        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                            @Override
                            public void onStart(String utteranceId) {}

                            @Override
                            public void onDone(String utteranceId) {
                                abandonFocus();
                            }

                            @Override
                            public void onError(String utteranceId) {
                                abandonFocus();
                            }
                        });
                        ttsReady = true;
                    }
                }
            });
        } catch (Exception ignored) {
            synchronized (LOCK) {
                ttsInitializing = false;
            }
        }
    }

    public static void playOfferAlert(Context context, String speechText) {
        init(context);
        AUDIO_EXEC.execute(() -> {
            requestNavFocus();
            playDualChime(880.0, 1174.66, 140, 180);
            if (speechText != null && !speechText.isEmpty()) {
                speakInternal(speechText);
            } else {
                abandonFocus();
            }
        });
    }

    public static void playCameraAlert(Context context, String speechText) {
        init(context);
        AUDIO_EXEC.execute(() -> {
            requestNavFocus();
            playDualChime(1046.5, 1046.5, 95, 110);
            if (speechText != null && !speechText.isEmpty()) {
                speakInternal(speechText);
            } else {
                abandonFocus();
            }
        });
    }

    public static void speakTurn(Context context, String instruction) {
        if (instruction == null || instruction.isEmpty()) return;
        init(context);
        AUDIO_EXEC.execute(() -> {
            requestNavFocus();
            speakInternal(instruction);
        });
    }

    private static void speakInternal(String text) {
        TextToSpeech engine;
        boolean ready;
        synchronized (LOCK) {
            engine = tts;
            ready = ttsReady;
        }
        if (engine == null || !ready) {
            abandonFocus();
            return;
        }
        try {
            Bundle params = new Bundle();
            params.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
            engine.speak(text, TextToSpeech.QUEUE_FLUSH, params, "uber_aa_" + System.currentTimeMillis());
        } catch (Exception ignored) {
            abandonFocus();
        }
    }

    private static void requestNavFocus() {
        AudioManager am;
        synchronized (LOCK) {
            am = audioManager;
        }
        if (am == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build();
                AudioFocusRequest req = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(false)
                    .build();
                synchronized (LOCK) {
                    activeFocusRequest = req;
                }
                am.requestAudioFocus(req);
            } else {
                am.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
            }
        } catch (Exception ignored) {}
    }

    private static void abandonFocus() {
        AudioManager am;
        AudioFocusRequest req;
        synchronized (LOCK) {
            am = audioManager;
            req = activeFocusRequest;
            activeFocusRequest = null;
        }
        if (am == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && req != null) {
                am.abandonAudioFocusRequest(req);
            } else {
                am.abandonAudioFocus(null);
            }
        } catch (Exception ignored) {}
    }

    private static void playDualChime(double freq1, double freq2, int ms1, int ms2) {
        try {
            int sampleRate = 22050;
            int count1 = (sampleRate * ms1) / 1000;
            int gapCount = (sampleRate * 45) / 1000;
            int count2 = (sampleRate * ms2) / 1000;
            int total = count1 + gapCount + count2;
            short[] pcm = new short[total];

            for (int i = 0; i < count1; i++) {
                double env = Math.min(1.0, Math.min(i / 180.0, (count1 - i) / 280.0));
                pcm[i] = (short) (Math.sin(2.0 * Math.PI * freq1 * i / sampleRate) * 12000 * env);
            }
            for (int i = 0; i < count2; i++) {
                double env = Math.min(1.0, Math.min(i / 180.0, (count2 - i) / 360.0));
                pcm[count1 + gapCount + i] = (short) (Math.sin(2.0 * Math.PI * freq2 * i / sampleRate) * 14000 * env);
            }

            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            AudioFormat format = new AudioFormat.Builder()
                .setSampleRate(sampleRate)
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                .build();

            int bufBytes = Math.max(
                total * 2,
                AudioTrack.getMinBufferSize(sampleRate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)
            );
            AudioTrack track = new AudioTrack.Builder()
                .setAudioAttributes(attrs)
                .setAudioFormat(format)
                .setBufferSizeInBytes(bufBytes)
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build();
            track.write(pcm, 0, pcm.length);
            track.play();
            Thread.sleep(ms1 + 45 + ms2 + 40);
            track.stop();
            track.release();
        } catch (Exception ignored) {}
    }
}
