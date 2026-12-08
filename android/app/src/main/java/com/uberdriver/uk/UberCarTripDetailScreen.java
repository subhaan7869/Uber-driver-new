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
 * Android Auto active trip details screen: Rider/Cash Meter/PIN, Pickup & Dropoff,
 * primary trip action, and 1-tap car-safe Quick Messages to rider.
 */
public class UberCarTripDetailScreen extends Screen {

    public UberCarTripDetailScreen(@NonNull CarContext carContext) {
        super(carContext);
    }

    @NonNull
    @Override
    public Template onGetTemplate() {
        UberCarAutoBridge.CarAutoState state = UberCarAutoBridge.getState(getCarContext());

        ItemList.Builder listBuilder = new ItemList.Builder();

        String fareNote = state.isCashJob && state.liveMeterFareText != null && !state.liveMeterFareText.isEmpty()
            ? ("Cash Meter " + state.liveMeterFareText)
            : state.activeFareText;
        String pinText = (state.activePinCode != null && !state.activePinCode.isEmpty())
            ? ("Rider PIN: " + state.activePinCode)
            : (state.isCashJob ? "Collect cash in vehicle" : "Standard card trip");

        listBuilder.addItem(
            new Row.Builder()
                .setTitle(state.activeServiceName + " · " + state.activeRiderName + " (" + fareNote + ")")
                .addText(pinText + " · " + (state.activePickupAddress != null && !state.activePickupAddress.isEmpty() ? state.activePickupAddress : state.city))
                .build()
        );

        String destText = (state.hasStopCoords && !state.activeStopVisited && state.activeStopAddress != null && !state.activeStopAddress.isEmpty())
            ? (state.activeStopAddress + " → " + state.activeDropoffAddress)
            : (state.activeDropoffAddress != null && !state.activeDropoffAddress.isEmpty() ? state.activeDropoffAddress : state.city);
        listBuilder.addItem(
            new Row.Builder()
                .setTitle(state.hasStopCoords && !state.activeStopVisited ? "Stop 1 → Dropoff" : "Dropoff Destination")
                .addText(destText)
                .build()
        );

        String stageBtnTitle = UberCarMainScreen.resolvePrimaryTripButtonTitle(state);
        String stageAction = UberCarMainScreen.resolvePrimaryTripAction(state);
        if (stageBtnTitle != null && stageAction != null) {
            listBuilder.addItem(
                new Row.Builder()
                    .setTitle(stageBtnTitle)
                    .addText("Advance trip stage")
                    .setOnClickListener(() -> {
                        UberCarAutoBridge.dispatchAction(getCarContext(), stageAction, null, null);
                        getScreenManager().pop();
                    })
                    .build()
            );
        }

        // 1-tap car-safe Quick Messages to rider
        listBuilder.addItem(
            new Row.Builder()
                .setTitle("Msg: \"I've arrived outside\"")
                .addText("Send instant arrival message with hazard lights note")
                .setOnClickListener(() -> {
                    UberCarAutoBridge.dispatchAction(getCarContext(), "quick_msg_arrived", null, null);
                    getScreenManager().pop();
                })
                .build()
        );

        listBuilder.addItem(
            new Row.Builder()
                .setTitle("Msg: \"2 mins away — traffic\"")
                .addText("Let " + state.activeRiderName + " know you're stuck in traffic")
                .setOnClickListener(() -> {
                    UberCarAutoBridge.dispatchAction(getCarContext(), "quick_msg_traffic", null, null);
                    getScreenManager().pop();
                })
                .build()
        );

        listBuilder.addItem(
            new Row.Builder()
                .setTitle("Msg: \"Waiting at pickup bay\"")
                .addText("Send pickup bay / kerb reminder")
                .setOnClickListener(() -> {
                    UberCarAutoBridge.dispatchAction(getCarContext(), "quick_msg_bay", null, null);
                    getScreenManager().pop();
                })
                .build()
        );

        return new ListTemplate.Builder()
            .setSingleList(listBuilder.build())
            .setHeaderAction(Action.BACK)
            .setTitle("Active Trip & Quick Messages")
            .build();
    }
}
