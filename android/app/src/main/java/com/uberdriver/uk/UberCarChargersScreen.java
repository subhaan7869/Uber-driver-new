package com.uberdriver.uk;

import androidx.annotation.NonNull;
import androidx.car.app.CarContext;
import androidx.car.app.Screen;
import androidx.car.app.model.Action;
import androidx.car.app.model.ItemList;
import androidx.car.app.model.ListTemplate;
import androidx.car.app.model.Row;
import androidx.car.app.model.Template;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Android Auto Nearby UK Rapid Chargers / Fuel Stations list.
 * Tapping any station activates Destination routing toward it.
 */
public class UberCarChargersScreen extends Screen {

    public UberCarChargersScreen(@NonNull CarContext carContext) {
        super(carContext);
    }

    @NonNull
    @Override
    public Template onGetTemplate() {
        UberCarAutoBridge.CarAutoState state = UberCarAutoBridge.getState(getCarContext());
        ItemList.Builder listBuilder = new ItemList.Builder();
        int count = 0;

        try {
            JSONArray arr = new JSONArray(state.nearbyChargersJson != null ? state.nearbyChargersJson : "[]");
            for (int i = 0; i < arr.length() && count < 5; i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item == null) continue;
                final String title = item.optString("title", "UK Station");
                final String subtitle = item.optString("subtitle", "Nearby");
                final double x = item.optDouble("x", state.driverX);
                final double y = item.optDouble("y", state.driverY);

                JSONObject navPayload = new JSONObject();
                navPayload.put("title", title);
                navPayload.put("x", x);
                navPayload.put("y", y);
                final String extraJson = navPayload.toString();

                listBuilder.addItem(
                    new Row.Builder()
                        .setTitle(title)
                        .addText(subtitle + " · Tap to route")
                        .setOnClickListener(() -> {
                            UberCarAutoBridge.dispatchAction(
                                getCarContext(),
                                "navigate_charger",
                                null,
                                null,
                                extraJson
                            );
                            getScreenManager().popToRoot();
                        })
                        .build()
                );
                count++;
            }
        } catch (Exception ignored) {}

        if (count == 0) {
            listBuilder.addItem(
                new Row.Builder()
                    .setTitle(state.isEV ? "No rapid chargers loaded yet" : "No petrol stations loaded yet")
                    .addText("Open app on phone to refresh nearby UK stations")
                    .build()
            );
        }

        return new ListTemplate.Builder()
            .setSingleList(listBuilder.build())
            .setHeaderAction(Action.BACK)
            .setTitle(state.isEV ? "UK Rapid Chargers" : "UK Fuel Stations")
            .build();
    }
}
