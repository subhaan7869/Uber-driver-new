package com.uberdriver.uk;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.os.Handler;
import android.os.Looper;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.car.app.AppManager;
import androidx.car.app.CarContext;
import androidx.car.app.Screen;
import androidx.car.app.model.Action;
import androidx.car.app.model.ActionStrip;
import androidx.car.app.model.CarIcon;
import androidx.car.app.model.DateTimeWithZone;
import androidx.car.app.model.Distance;
import androidx.car.app.model.Template;
import androidx.car.app.navigation.NavigationManager;
import androidx.car.app.navigation.NavigationManagerCallback;
import androidx.car.app.navigation.model.Destination;
import androidx.car.app.navigation.model.Lane;
import androidx.car.app.navigation.model.LaneDirection;
import androidx.car.app.navigation.model.Maneuver;
import androidx.car.app.navigation.model.MessageInfo;
import androidx.car.app.navigation.model.NavigationTemplate;
import androidx.car.app.navigation.model.RoutingInfo;
import androidx.car.app.navigation.model.Step;
import androidx.car.app.navigation.model.TravelEstimate;
import androidx.car.app.navigation.model.Trip;
import androidx.core.graphics.drawable.IconCompat;
import androidx.lifecycle.DefaultLifecycleObserver;
import androidx.lifecycle.LifecycleOwner;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;
import java.util.TimeZone;

/**
 * Primary Android Auto NavigationTemplate screen synced live with Uber Driver UK:
 * - Shows live dark-mode map & Pickup->Dropoff preview during incoming offers
 * - Shows UK Lane Guidance, "Then..." Next Turn preview, and real roundabout exit numbers during trips
 * - Provides quick map controls for Chargers/Fuel and Car Voice Nav
 */
public class UberCarMainScreen extends Screen implements DefaultLifecycleObserver {

    private final UberCarMapRenderer mapRenderer = new UberCarMapRenderer();
    private final NavigationManager navigationManager;
    private final Handler offerTickerHandler = new Handler(Looper.getMainLooper());
    private boolean navigationActive = false;
    private String lastOfferTickId = "";

    private final Runnable offerCountdownRunnable = new Runnable() {
        @Override
        public void run() {
            UberCarAutoBridge.CarAutoState state = UberCarAutoBridge.getState(getCarContext());
            if (!state.hasOffer || !"idle".equals(state.tripStage)) {
                lastOfferTickId = "";
                return;
            }
            if (state.offerExpiresAtMs > 0L && System.currentTimeMillis() >= state.offerExpiresAtMs) {
                UberCarAutoBridge.dispatchAction(getCarContext(), "decline", state.offerId, state.offerJson);
                lastOfferTickId = "";
                return;
            }
            invalidate();
            offerTickerHandler.postDelayed(this, 1000L);
        }
    };

    public UberCarMainScreen(@NonNull CarContext carContext) {
        super(carContext);
        getLifecycle().addObserver(this);
        carContext.getCarService(AppManager.class).setSurfaceCallback(mapRenderer);
        navigationManager = carContext.getCarService(NavigationManager.class);
        navigationManager.setNavigationManagerCallback(new NavigationManagerCallback() {
            @Override
            public void onStopNavigation() {
                navigationActive = false;
            }

            @Override
            public void onAutoDriveEnabled() {
                // App drives route telemetry directly from UK GPS / route simulator
            }
        });
    }

    @Override
    public void onResume(@NonNull LifecycleOwner owner) {
        UberCarAutoBridge.CarAutoState state = UberCarAutoBridge.getState(getCarContext());
        mapRenderer.updateState(state);
        syncOfferTicker(state);
    }

    @Override
    public void onStop(@NonNull LifecycleOwner owner) {
        offerTickerHandler.removeCallbacks(offerCountdownRunnable);
        lastOfferTickId = "";
    }

    public void onBridgeStateUpdated(UberCarAutoBridge.CarAutoState state) {
        mapRenderer.updateState(state);
        syncOfferTicker(state);
        invalidate();
    }

    private void syncOfferTicker(UberCarAutoBridge.CarAutoState state) {
        boolean offerLive = state != null && state.hasOffer && "idle".equals(state.tripStage);
        if (offerLive) {
            if (!state.offerId.equals(lastOfferTickId)) {
                lastOfferTickId = state.offerId;
                offerTickerHandler.removeCallbacks(offerCountdownRunnable);
                offerTickerHandler.postDelayed(offerCountdownRunnable, 1000L);
            }
        } else if (!lastOfferTickId.isEmpty()) {
            lastOfferTickId = "";
            offerTickerHandler.removeCallbacks(offerCountdownRunnable);
        }
    }

    @Nullable
    public static String resolvePrimaryTripButtonTitle(UberCarAutoBridge.CarAutoState state) {
        if (state == null || state.tripStage == null) return null;
        switch (state.tripStage) {
            case "pickup":
                return "Arrived";
            case "waiting":
                return "Start Trip";
            case "enroute":
                return (state.hasStopCoords && !state.activeStopVisited) ? "At Stop" : "Dropoff";
            case "stop_wait":
                return "Continue";
            case "dropoff_arrived":
                return "Complete";
            default:
                return null;
        }
    }

    @Nullable
    public static String resolvePrimaryTripAction(UberCarAutoBridge.CarAutoState state) {
        if (state == null || state.tripStage == null) return null;
        switch (state.tripStage) {
            case "pickup":
                return "trip_arrive_pickup";
            case "waiting":
                return "trip_start";
            case "enroute":
                return (state.hasStopCoords && !state.activeStopVisited)
                    ? "trip_arrive_stop"
                    : "trip_arrive_dropoff";
            case "stop_wait":
                return "trip_continue_stop";
            case "dropoff_arrived":
                return "trip_complete";
            default:
                return null;
        }
    }

    @NonNull
    @Override
    public Template onGetTemplate() {
        UberCarAutoBridge.CarAutoState state = UberCarAutoBridge.getState(getCarContext());
        mapRenderer.updateState(state);

        boolean isActiveTrip = state.tripStage != null
            && !"idle".equals(state.tripStage)
            && !"completed".equals(state.tripStage);
        boolean isOfferPreview = !isActiveTrip
            && state.hasOffer
            && state.offerId != null
            && !state.offerId.isEmpty();

        // 1. Top-right ActionStrip (max 2 text buttons)
        ActionStrip.Builder actionStripBuilder = new ActionStrip.Builder();
        if (isOfferPreview) {
            final String offerId = state.offerId;
            final String offerJson = state.offerJson;
            actionStripBuilder.addAction(
                new Action.Builder()
                    .setTitle("Accept " + state.offerFareText)
                    .setOnClickListener(() ->
                        UberCarAutoBridge.dispatchAction(getCarContext(), "accept", offerId, offerJson)
                    )
                    .build()
            );
            actionStripBuilder.addAction(
                new Action.Builder()
                    .setTitle("Decline")
                    .setOnClickListener(() ->
                        UberCarAutoBridge.dispatchAction(getCarContext(), "decline", offerId, offerJson)
                    )
                    .build()
            );
        } else if (isActiveTrip) {
            String primaryLabel = resolvePrimaryTripButtonTitle(state);
            String primaryAction = resolvePrimaryTripAction(state);
            if (primaryLabel != null && primaryAction != null) {
                actionStripBuilder.addAction(
                    new Action.Builder()
                        .setTitle(primaryLabel)
                        .setOnClickListener(() ->
                            UberCarAutoBridge.dispatchAction(getCarContext(), primaryAction, null, null)
                        )
                        .build()
                );
            }
            actionStripBuilder.addAction(
                new Action.Builder()
                    .setTitle("Trip Info")
                    .setOnClickListener(() ->
                        getScreenManager().push(new UberCarTripDetailScreen(getCarContext()))
                    )
                    .build()
            );
        } else {
            String primaryIdleTitle = state.online
                ? (state.isOnBreak ? "Resume" : "Break")
                : "Go Online";
            String primaryIdleAction = state.online ? "coffee_break" : "toggle_online";
            actionStripBuilder.addAction(
                new Action.Builder()
                    .setTitle(primaryIdleTitle)
                    .setOnClickListener(() ->
                        UberCarAutoBridge.dispatchAction(getCarContext(), primaryIdleAction, null, null)
                    )
                    .build()
            );
            String earningsLabel = (state.earningsText != null && !state.earningsText.isEmpty())
                ? state.earningsText
                : "£0.00";
            actionStripBuilder.addAction(
                new Action.Builder()
                    .setTitle(earningsLabel)
                    .setOnClickListener(() ->
                        getScreenManager().push(new UberCarStatusScreen(getCarContext()))
                    )
                    .build()
            );
        }

        // 2. Map ActionStrip (Pan + Recenter + Chargers/Fuel + Voice Nav Toggle)
        CarIcon recenterIcon = new CarIcon.Builder(
            IconCompat.createWithResource(getCarContext(), R.drawable.ic_aa_recenter)
        ).build();
        CarIcon chargerIcon = new CarIcon.Builder(
            IconCompat.createWithResource(getCarContext(), R.drawable.ic_aa_charger)
        ).build();
        CarIcon voiceIcon = new CarIcon.Builder(
            IconCompat.createWithResource(
                getCarContext(),
                state.voiceNavEnabled ? R.drawable.ic_aa_volume_on : R.drawable.ic_aa_volume_off
            )
        ).build();

        ActionStrip mapActionStrip = new ActionStrip.Builder()
            .addAction(Action.PAN)
            .addAction(
                new Action.Builder()
                    .setIcon(recenterIcon)
                    .setOnClickListener(mapRenderer::recenter)
                    .build()
            )
            .addAction(
                new Action.Builder()
                    .setIcon(chargerIcon)
                    .setOnClickListener(() ->
                        getScreenManager().push(new UberCarChargersScreen(getCarContext()))
                    )
                    .build()
            )
            .addAction(
                new Action.Builder()
                    .setIcon(voiceIcon)
                    .setOnClickListener(() ->
                        UberCarAutoBridge.dispatchAction(getCarContext(), "toggle_voice_nav", null, null)
                    )
                    .build()
            )
            .build();

        NavigationTemplate.Builder templateBuilder = new NavigationTemplate.Builder()
            .setActionStrip(actionStripBuilder.build())
            .setMapActionStrip(mapActionStrip)
            .setPanModeListener(mapRenderer::setPanMode);

        // 3. NavigationInfo (Turn-by-turn + Next Step + Lanes, Offer Card over live map, or Idle status)
        if (isActiveTrip) {
            syncNavigationManager(true, state);

            Step currentStep = buildCurrentStep(state, true);
            Distance stepDistance = toCarDistance(state.milesToTurn);

            RoutingInfo.Builder routingBuilder = new RoutingInfo.Builder()
                .setCurrentStep(currentStep, stepDistance)
                .setLoading(false);

            Step nextStep = buildNextStep(state);
            if (nextStep != null) {
                routingBuilder.setNextStep(nextStep);
            }

            TravelEstimate destEstimate = buildDestinationEstimate(state);

            templateBuilder.setNavigationInfo(routingBuilder.build());
            templateBuilder.setDestinationTravelEstimate(destEstimate);
        } else if (isOfferPreview) {
            syncNavigationManager(false, state);

            long secLeft = state.offerExpiresAtMs > 0L
                ? Math.max(0L, (state.offerExpiresAtMs - System.currentTimeMillis() + 999L) / 1000L)
                : 15L;

            String badgeParts = "";
            if (state.offerPayPerMileText != null && !state.offerPayPerMileText.isEmpty()) {
                badgeParts += " (" + state.offerPayPerMileText + ")";
            }
            if (state.offerIsCash) {
                badgeParts += " · CASH";
            }
            if (state.offerMerchantName != null && !state.offerMerchantName.isEmpty()) {
                badgeParts += " · " + state.offerMerchantName;
            }
            String title = state.offerServiceName + " · " + state.offerFareText + badgeParts;

            String pickupShort = (state.offerPickupAddress != null && !state.offerPickupAddress.isEmpty())
                ? state.offerPickupAddress
                : state.city;
            String dropoffShort = (state.offerDropoffAddress != null && !state.offerDropoffAddress.isEmpty())
                ? state.offerDropoffAddress
                : state.city;
            String body = String.format(
                Locale.UK,
                "Pickup %dm (%.1f mi) %s · Trip %dm (%.1f mi) → %s · %ds",
                state.offerPickupMin,
                state.offerPickupMiles,
                pickupShort,
                state.offerTripMin,
                state.offerTripMiles,
                dropoffShort,
                secLeft
            );

            CarIcon carIcon = new CarIcon.Builder(
                IconCompat.createWithResource(getCarContext(), R.drawable.ic_aa_car)
            ).build();

            MessageInfo offerInfo = new MessageInfo.Builder(title)
                .setText(body)
                .setImage(carIcon)
                .build();
            templateBuilder.setNavigationInfo(offerInfo);
        } else {
            syncNavigationManager(false, state);

            CarIcon carIcon = new CarIcon.Builder(
                IconCompat.createWithResource(getCarContext(), R.drawable.ic_aa_car)
            ).build();

            String msgTitle = state.isOnBreak
                ? ("Coffee Break · " + state.city)
                : state.online
                ? ("Finding UK trips · " + state.city)
                : ("Uber Driver UK · Offline");
            String msgBody;
            if (state.destinationActive && state.destinationLabel != null && !state.destinationLabel.isEmpty()) {
                msgBody = "Routing → " + state.destinationLabel + " · " + state.demandText;
            } else if (state.isOnBreak) {
                msgBody = "New requests paused · Tap Resume when ready";
            } else if (state.online) {
                msgBody = state.demandText + " · " + state.questStreakText;
            } else {
                msgBody = state.city + " · Tap Go Online to start driving";
            }

            MessageInfo messageInfo = new MessageInfo.Builder(msgTitle)
                .setText(msgBody)
                .setImage(carIcon)
                .build();

            templateBuilder.setNavigationInfo(messageInfo);
        }

        return templateBuilder.build();
    }

    private Step buildCurrentStep(UberCarAutoBridge.CarAutoState state, boolean includeLanes) {
        int maneuverType = mapManeuverType(state.maneuverKind, state.tripStage);
        int iconRes = mapManeuverIconRes(state.maneuverKind, state.tripStage);
        CarIcon maneuverIcon = new CarIcon.Builder(
            IconCompat.createWithResource(getCarContext(), iconRes)
        ).build();

        Maneuver.Builder maneuverBuilder = new Maneuver.Builder(maneuverType)
            .setIcon(maneuverIcon);
        if (maneuverType == Maneuver.TYPE_ROUNDABOUT_ENTER_AND_EXIT_CW) {
            maneuverBuilder.setRoundaboutExitNumber(Math.max(1, Math.min(6, state.roundaboutExit)));
        }

        String title = (state.maneuverTitle != null && !state.maneuverTitle.isEmpty())
            ? state.maneuverTitle
            : ("pickup".equals(state.tripStage)
                ? ("Pickup · " + state.activeRiderName)
                : ("Dropoff · " + state.activeDropoffAddress));

        Step.Builder stepBuilder = new Step.Builder(title)
            .setManeuver(maneuverBuilder.build());

        if (includeLanes && state.lanesJson != null && !"[]".equals(state.lanesJson)) {
            try {
                JSONArray lanesArr = new JSONArray(state.lanesJson);
                if (lanesArr.length() > 0) {
                    int addedCount = 0;
                    for (int i = 0; i < lanesArr.length() && i < 4; i++) {
                        JSONObject l = lanesArr.optJSONObject(i);
                        if (l == null) continue;
                        String dir = l.optString("direction", "straight");
                        boolean rec = l.optBoolean("recommended", false);
                        int shape = "left".equals(dir)
                            ? LaneDirection.SHAPE_NORMAL_LEFT
                            : ("right".equals(dir) ? LaneDirection.SHAPE_NORMAL_RIGHT : LaneDirection.SHAPE_STRAIGHT);
                        stepBuilder.addLane(
                            new Lane.Builder()
                                .addDirection(LaneDirection.create(shape, rec))
                                .build()
                        );
                        addedCount++;
                    }
                    if (addedCount > 0) {
                        Bitmap lanesBmp = buildLanesBitmap(lanesArr);
                        if (lanesBmp != null) {
                            stepBuilder.setLanesImage(
                                new CarIcon.Builder(IconCompat.createWithBitmap(lanesBmp)).build()
                            );
                        }
                    }
                }
            } catch (Exception ignored) {}
        }

        return stepBuilder.build();
    }

    @Nullable
    private Step buildNextStep(UberCarAutoBridge.CarAutoState state) {
        if (!state.hasNextStep || state.nextManeuverTitle == null || state.nextManeuverTitle.isEmpty()) {
            return null;
        }
        int maneuverType = mapManeuverType(state.nextManeuverKind, "enroute");
        int iconRes = mapManeuverIconRes(state.nextManeuverKind, "enroute");
        CarIcon maneuverIcon = new CarIcon.Builder(
            IconCompat.createWithResource(getCarContext(), iconRes)
        ).build();

        Maneuver.Builder mb = new Maneuver.Builder(maneuverType).setIcon(maneuverIcon);
        if (maneuverType == Maneuver.TYPE_ROUNDABOUT_ENTER_AND_EXIT_CW) {
            mb.setRoundaboutExitNumber(1);
        }
        return new Step.Builder(state.nextManeuverTitle)
            .setManeuver(mb.build())
            .build();
    }

    @Nullable
    private Bitmap buildLanesBitmap(JSONArray lanesArr) {
        try {
            int count = Math.min(4, lanesArr.length());
            if (count <= 0) return null;
            int cellW = 44;
            int w = count * cellW;
            int h = 44;
            Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(bmp);
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(4.5f);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND);

            for (int i = 0; i < count; i++) {
                JSONObject l = lanesArr.optJSONObject(i);
                String dir = l != null ? l.optString("direction", "straight") : "straight";
                boolean rec = l != null && l.optBoolean("recommended", false);
                p.setColor(rec ? Color.WHITE : Color.argb(120, 200, 205, 215));
                float cx = i * cellW + cellW / 2f;
                Path path = new Path();
                path.moveTo(cx, 36f);
                path.lineTo(cx, 16f);
                if ("left".equals(dir)) {
                    path.lineTo(cx - 10f, 10f);
                    c.drawPath(path, p);
                    c.drawLine(cx - 10f, 10f, cx - 2f, 10f, p);
                    c.drawLine(cx - 10f, 10f, cx - 10f, 18f, p);
                } else if ("right".equals(dir)) {
                    path.lineTo(cx + 10f, 10f);
                    c.drawPath(path, p);
                    c.drawLine(cx + 10f, 10f, cx + 2f, 10f, p);
                    c.drawLine(cx + 10f, 10f, cx + 10f, 18f, p);
                } else {
                    path.lineTo(cx, 8f);
                    c.drawPath(path, p);
                    c.drawLine(cx, 8f, cx - 6f, 15f, p);
                    c.drawLine(cx, 8f, cx + 6f, 15f, p);
                }
            }
            return bmp;
        } catch (Exception e) {
            return null;
        }
    }

    private TravelEstimate buildDestinationEstimate(UberCarAutoBridge.CarAutoState state) {
        long remSec = Math.max(30L, state.remainingSeconds);
        long etaMs = System.currentTimeMillis() + (remSec * 1000L);
        DateTimeWithZone eta = DateTimeWithZone.create(etaMs, TimeZone.getDefault());
        Distance dist = toCarDistance(state.remainingMiles);
        return new TravelEstimate.Builder(dist, eta)
            .setRemainingTimeSeconds(remSec)
            .build();
    }

    private Distance toCarDistance(double miles) {
        double safeMiles = Math.max(0.0, miles);
        if (safeMiles >= 0.2) {
            return Distance.create(Math.round(safeMiles * 10.0) / 10.0, Distance.UNIT_MILES_P1);
        }
        double yards = Math.max(20.0, Math.round((safeMiles * 1760.0) / 10.0) * 10.0);
        return Distance.create(yards, Distance.UNIT_YARDS);
    }

    private void syncNavigationManager(boolean active, UberCarAutoBridge.CarAutoState state) {
        if (navigationManager == null) return;
        try {
            if (active) {
                if (!navigationActive) {
                    navigationManager.navigationStarted();
                    navigationActive = true;
                }
                String destName = "pickup".equals(state.tripStage) || "waiting".equals(state.tripStage)
                    ? ("Pickup " + state.activeRiderName)
                    : ((state.hasStopCoords && !state.activeStopVisited) ? "Stop 1" : "Dropoff");
                String destAddress = "pickup".equals(state.tripStage) || "waiting".equals(state.tripStage)
                    ? state.activePickupAddress
                    : ((state.hasStopCoords && !state.activeStopVisited)
                        ? state.activeStopAddress
                        : state.activeDropoffAddress);
                if (destAddress == null || destAddress.isEmpty()) destAddress = state.city;

                Destination dest = new Destination.Builder()
                    .setName(destName)
                    .setAddress(destAddress)
                    .build();
                TravelEstimate destEst = buildDestinationEstimate(state);
                Step step = buildCurrentStep(state, false);
                TravelEstimate stepEst = new TravelEstimate.Builder(
                    toCarDistance(state.milesToTurn),
                    DateTimeWithZone.create(System.currentTimeMillis() + 60_000L, TimeZone.getDefault())
                ).setRemainingTimeSeconds(60L).build();

                Trip trip = new Trip.Builder()
                    .addDestination(dest, destEst)
                    .addStep(step, stepEst)
                    .setCurrentRoad(state.city)
                    .build();
                navigationManager.updateTrip(trip);
            } else if (navigationActive) {
                navigationManager.navigationEnded();
                navigationActive = false;
            }
        } catch (Exception ignored) {}
    }

    private static int mapManeuverType(String kind, String stage) {
        if ("waiting".equals(stage) || "stop_wait".equals(stage) || "dropoff_arrived".equals(stage) || "arrive".equals(kind)) {
            return Maneuver.TYPE_DESTINATION;
        }
        if ("turn-left".equals(kind)) return Maneuver.TYPE_TURN_NORMAL_LEFT;
        if ("turn-right".equals(kind)) return Maneuver.TYPE_TURN_NORMAL_RIGHT;
        if ("roundabout".equals(kind)) return Maneuver.TYPE_ROUNDABOUT_ENTER_AND_EXIT_CW;
        if ("merge".equals(kind)) return Maneuver.TYPE_MERGE_SIDE_UNSPECIFIED;
        return Maneuver.TYPE_STRAIGHT;
    }

    private static int mapManeuverIconRes(String kind, String stage) {
        if ("waiting".equals(stage) || "stop_wait".equals(stage) || "dropoff_arrived".equals(stage) || "arrive".equals(kind)) {
            return R.drawable.ic_aa_arrive;
        }
        if ("turn-left".equals(kind)) return R.drawable.ic_aa_turn_left;
        if ("turn-right".equals(kind)) return R.drawable.ic_aa_turn_right;
        if ("roundabout".equals(kind)) return R.drawable.ic_aa_roundabout;
        return R.drawable.ic_aa_arrow_straight;
    }
}
