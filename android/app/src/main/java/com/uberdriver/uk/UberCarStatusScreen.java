package com.uberdriver.uk;

import androidx.annotation.NonNull;
import androidx.car.app.CarContext;
import androidx.car.app.Screen;
import androidx.car.app.model.Action;
import androidx.car.app.model.ItemList;
import androidx.car.app.model.ListTemplate;
import androidx.car.app.model.Row;
import androidx.car.app.model.Template;

/**
 * Android Auto Driver Hub screen: Today's Earnings, Online/Offline, Coffee Break,
 * Voice Navigation Mute/Unmute, and Nearby Chargers/Fuel.
 */
public class UberCarStatusScreen extends Screen {

    public UberCarStatusScreen(@NonNull CarContext carContext) {
        super(carContext);
    }

    @NonNull
    @Override
    public Template onGetTemplate() {
        UberCarAutoBridge.CarAutoState state = UberCarAutoBridge.getState(getCarContext());

        ItemList.Builder listBuilder = new ItemList.Builder();

        listBuilder.addItem(
            new Row.Builder()
                .setTitle("Today's Earnings · " + state.earningsText)
                .addText(state.questStreakText + " · " + state.demandText)
                .build()
        );

        listBuilder.addItem(
            new Row.Builder()
                .setTitle(state.online ? "Go Offline" : "Go Online")
                .addText(state.online ? "Online in " + state.city + " · Tap to finish shift" : "Offline · Tap to start receiving trips")
                .setOnClickListener(() -> {
                    UberCarAutoBridge.dispatchAction(getCarContext(), "toggle_online", null, null);
                    getScreenManager().pop();
                })
                .build()
        );

        if (state.online) {
            listBuilder.addItem(
                new Row.Builder()
                    .setTitle(state.isOnBreak ? "Resume Requests (End Break)" : "Take Coffee Break (20 min)")
                    .addText(state.isOnBreak ? "Break active · Airport queue preserved" : "Pause incoming pings without going offline")
                    .setOnClickListener(() -> {
                        UberCarAutoBridge.dispatchAction(getCarContext(), "coffee_break", null, null);
                        getScreenManager().pop();
                    })
                    .build()
            );
        }

        listBuilder.addItem(
            new Row.Builder()
                .setTitle(state.isEV
                    ? ("Nearby Rapid Chargers (" + state.batteryPct + "% EV)")
                    : ("Nearby Petrol Stations (" + state.batteryPct + "% Fuel)"))
                .addText("View closest UK stations & route directly")
                .setBrowsable(true)
                .setOnClickListener(() ->
                    getScreenManager().push(new UberCarChargersScreen(getCarContext()))
                )
                .build()
        );

        listBuilder.addItem(
            new Row.Builder()
                .setTitle(state.voiceNavEnabled ? "Car Voice Guidance: ON" : "Car Voice Guidance: MUTED")
                .addText("Tap to " + (state.voiceNavEnabled ? "mute" : "unmute") + " spoken turns & chimes")
                .setOnClickListener(() -> {
                    UberCarAutoBridge.dispatchAction(getCarContext(), "toggle_voice_nav", null, null);
                    invalidate();
                })
                .build()
        );

        return new ListTemplate.Builder()
            .setSingleList(listBuilder.build())
            .setHeaderAction(Action.BACK)
            .setTitle(state.driverName + " · Driver Hub")
            .build();
    }
}
