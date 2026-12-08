package com.uberdriver.uk;

import android.content.Intent;

import androidx.annotation.NonNull;
import androidx.car.app.Screen;
import androidx.car.app.ScreenManager;
import androidx.car.app.Session;
import androidx.lifecycle.DefaultLifecycleObserver;
import androidx.lifecycle.LifecycleOwner;

/**
 * Android Auto Session bridging live Uber Driver UK state updates, offer alerts,
 * and car guidance audio to the car display.
 */
public class UberCarSession extends Session implements DefaultLifecycleObserver, UberCarAutoBridge.StateListener {

    private UberCarMainScreen mainScreen;
    private String lastAnnouncedOfferId = "";
    private String lastSpokenManeuver = "";
    private String lastWarnedCamera = "";

    public UberCarSession() {
        getLifecycle().addObserver(this);
    }

    @NonNull
    @Override
    public Screen onCreateScreen(@NonNull Intent intent) {
        mainScreen = new UberCarMainScreen(getCarContext());
        return mainScreen;
    }

    @Override
    public void onCreate(@NonNull LifecycleOwner owner) {
        UberCarAutoBridge.setAutoConnected(true);
        UberCarAudioManager.init(getCarContext());
        UberCarAutoBridge.addListener(this);
    }

    @Override
    public void onDestroy(@NonNull LifecycleOwner owner) {
        UberCarAutoBridge.removeListener(this);
        UberCarAutoBridge.setAutoConnected(false);
    }

    @Override
    public void onCarAutoStateChanged(UberCarAutoBridge.CarAutoState state) {
        if (mainScreen != null) {
            mainScreen.onBridgeStateUpdated(state);
        }

        handleInCarAudio(state);

        ScreenManager sm = getCarContext().getCarService(ScreenManager.class);
        Screen top = sm.getTop();
        if (top != null && top != mainScreen) {
            top.invalidate();
        }
    }

    private void handleInCarAudio(UberCarAutoBridge.CarAutoState state) {
        if (state == null) return;

        // 1. Announce incoming offer over car speakers with ducking
        boolean hasOffer = state.hasOffer && "idle".equals(state.tripStage) && state.offerId != null && !state.offerId.isEmpty();
        if (hasOffer) {
            if (!state.offerId.equals(lastAnnouncedOfferId)) {
                lastAnnouncedOfferId = state.offerId;
                String speech = "";
                if (state.voiceNavEnabled) {
                    String safeFare = state.offerFareText != null ? state.offerFareText.replace("£", "") : "0";
                    String prefix = (state.offerMerchantName != null && !state.offerMerchantName.isEmpty())
                        ? ("Uber Eats from " + state.offerMerchantName)
                        : state.offerServiceName;
                    speech = "New " + prefix + " request, " + safeFare + " pounds, " + state.offerPickupMin + " minutes away.";
                }
                UberCarAudioManager.playOfferAlert(getCarContext(), speech);
            }
        } else {
            lastAnnouncedOfferId = "";
        }

        // 2. Speed camera alert
        String cam = state.nearbyCameraLabel != null ? state.nearbyCameraLabel : "";
        if (!cam.isEmpty()) {
            if (!cam.equals(lastWarnedCamera)) {
                lastWarnedCamera = cam;
                String speech = state.voiceNavEnabled ? "Speed camera ahead." : "";
                UberCarAudioManager.playCameraAlert(getCarContext(), speech);
            }
        } else {
            lastWarnedCamera = "";
        }

        // 3. Spoken turn-by-turn instruction when maneuver changes
        boolean activeNav = "pickup".equals(state.tripStage) || "enroute".equals(state.tripStage);
        if (activeNav && state.voiceNavEnabled && state.maneuverTitle != null && !state.maneuverTitle.isEmpty()) {
            String key = state.activeTripId + "|" + state.tripStage + "|" + state.maneuverTitle;
            if (!key.equals(lastSpokenManeuver)) {
                lastSpokenManeuver = key;
                UberCarAudioManager.speakTurn(getCarContext(), state.maneuverTitle);
            }
        } else if (!activeNav) {
            lastSpokenManeuver = "";
        }
    }
}
