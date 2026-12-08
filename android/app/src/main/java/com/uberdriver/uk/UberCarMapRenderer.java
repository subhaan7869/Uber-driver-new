package com.uberdriver.uk;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.util.LruCache;
import android.view.Surface;

import androidx.annotation.NonNull;
import androidx.car.app.SurfaceCallback;
import androidx.car.app.SurfaceContainer;

import org.json.JSONArray;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Renders a realistic dark-mode UK navigation map onto the Android Auto car surface:
 * - Real CartoDB Dark Matter UK street tiles (with fallback UK road grid)
 * - Smooth heading-up rotation during navigation & cruising
 * - Incoming offer route preview framing Driver -> Pickup -> Dropoff
 * - Traffic-colored route accents, UK speed cameras, busy Uber Eats flame pins, and surge zones
 * - Live MPH speedometer beside UK speed limit roundel & Cash Taxi Meter pill
 */
public class UberCarMapRenderer implements SurfaceCallback {

    // Exact UK projection constants matching src/utils/ukGeo.ts
    private static final double LAT_MAX = 58.7;
    private static final double LAT_MIN = 49.85;
    private static final double PX_PER_LAT = 870.0 / (LAT_MAX - LAT_MIN);
    private static final double PX_PER_LNG = PX_PER_LAT * 0.588;
    private static final double CENTER_LNG = -2.3;
    private static final double CENTER_X = 520.0;
    private static final double TOP_Y = 65.0;

    private final Object surfaceLock = new Object();
    private Surface surface;
    private int width = 0;
    private int height = 0;
    private Rect visibleArea = null;
    private Rect stableArea = null;

    private float panOffsetX = 0f;
    private float panOffsetY = 0f;
    private float zoomScale = 125.0f; // pixels per UK map unit
    private float userZoomOverride = 0f;
    private boolean isPanMode = false;

    private UberCarAutoBridge.CarAutoState state = new UberCarAutoBridge.CarAutoState();

    // Async dark-mode UK street tile cache (CartoDB Dark Matter)
    private final LruCache<String, Bitmap> tileCache = new LruCache<String, Bitmap>(48) {
        @Override
        protected int sizeOf(String key, Bitmap value) {
            return Math.max(1, value.getByteCount() / 1024);
        }
    };
    private final Set<String> inflightTiles = Collections.synchronizedSet(new HashSet<>());
    private final ExecutorService tileExecutor = Executors.newFixedThreadPool(2);

    private final Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint tilePaint = new Paint(Paint.FILTER_BITMAP_FLAG);
    private final Paint minorRoadPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint majorRoadPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint routeCasingPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint routeLinePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint trafficAmberPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint trafficRedPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint offerRoutePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint surgeFillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint surgeStrokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint surgeTextPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint eatsFillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint eatsStrokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint labelPillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint smallLabelPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint pinPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint pinLabelPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint puckRingPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint puckFillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint puckArrowPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint speedRingPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint speedFillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint speedTextPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint hudBgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint hudTextPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mphPillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mphTextPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mphUnitPaint = new Paint(Paint.ANTI_ALIAS_FLAG);

    public UberCarMapRenderer() {
        bgPaint.setColor(Color.parseColor("#0D1017"));

        minorRoadPaint.setColor(Color.parseColor("#181E29"));
        minorRoadPaint.setStrokeWidth(2.5f);
        minorRoadPaint.setStyle(Paint.Style.STROKE);

        majorRoadPaint.setColor(Color.parseColor("#252F40"));
        majorRoadPaint.setStrokeWidth(6f);
        majorRoadPaint.setStyle(Paint.Style.STROKE);
        majorRoadPaint.setStrokeCap(Paint.Cap.ROUND);

        routeCasingPaint.setColor(Color.parseColor("#0B2559"));
        routeCasingPaint.setStrokeWidth(20f);
        routeCasingPaint.setStyle(Paint.Style.STROKE);
        routeCasingPaint.setStrokeCap(Paint.Cap.ROUND);
        routeCasingPaint.setStrokeJoin(Paint.Join.ROUND);

        routeLinePaint.setColor(Color.parseColor("#276EF1"));
        routeLinePaint.setStrokeWidth(11f);
        routeLinePaint.setStyle(Paint.Style.STROKE);
        routeLinePaint.setStrokeCap(Paint.Cap.ROUND);
        routeLinePaint.setStrokeJoin(Paint.Join.ROUND);

        trafficAmberPaint.setColor(Color.parseColor("#F59E0B"));
        trafficAmberPaint.setStrokeWidth(11f);
        trafficAmberPaint.setStyle(Paint.Style.STROKE);
        trafficAmberPaint.setStrokeCap(Paint.Cap.ROUND);

        trafficRedPaint.setColor(Color.parseColor("#E11900"));
        trafficRedPaint.setStrokeWidth(11f);
        trafficRedPaint.setStyle(Paint.Style.STROKE);
        trafficRedPaint.setStrokeCap(Paint.Cap.ROUND);

        offerRoutePaint.setColor(Color.parseColor("#3B82F6"));
        offerRoutePaint.setStrokeWidth(10f);
        offerRoutePaint.setStyle(Paint.Style.STROKE);
        offerRoutePaint.setStrokeCap(Paint.Cap.ROUND);
        offerRoutePaint.setStrokeJoin(Paint.Join.ROUND);
        offerRoutePaint.setPathEffect(new DashPathEffect(new float[]{22f, 12f}, 0f));

        surgeFillPaint.setColor(Color.argb(46, 234, 88, 12));
        surgeFillPaint.setStyle(Paint.Style.FILL);
        surgeStrokePaint.setColor(Color.argb(175, 249, 115, 22));
        surgeStrokePaint.setStrokeWidth(2.5f);
        surgeStrokePaint.setStyle(Paint.Style.STROKE);

        surgeTextPaint.setColor(Color.WHITE);
        surgeTextPaint.setTextSize(24f);
        surgeTextPaint.setTypeface(Typeface.DEFAULT_BOLD);
        surgeTextPaint.setTextAlign(Paint.Align.CENTER);

        eatsFillPaint.setColor(Color.parseColor("#EA580C"));
        eatsFillPaint.setStyle(Paint.Style.FILL);
        eatsStrokePaint.setColor(Color.WHITE);
        eatsStrokePaint.setStrokeWidth(3f);
        eatsStrokePaint.setStyle(Paint.Style.STROKE);

        labelPillPaint.setColor(Color.argb(215, 17, 20, 27));
        labelPillPaint.setStyle(Paint.Style.FILL);

        smallLabelPaint.setColor(Color.WHITE);
        smallLabelPaint.setTextSize(20f);
        smallLabelPaint.setTypeface(Typeface.DEFAULT_BOLD);
        smallLabelPaint.setTextAlign(Paint.Align.CENTER);

        pinPaint.setStyle(Paint.Style.FILL);
        pinLabelPaint.setColor(Color.WHITE);
        pinLabelPaint.setTextSize(23f);
        pinLabelPaint.setTypeface(Typeface.DEFAULT_BOLD);
        pinLabelPaint.setTextAlign(Paint.Align.CENTER);

        puckRingPaint.setColor(Color.WHITE);
        puckRingPaint.setStyle(Paint.Style.FILL);
        puckFillPaint.setColor(Color.parseColor("#276EF1"));
        puckFillPaint.setStyle(Paint.Style.FILL);
        puckArrowPaint.setColor(Color.WHITE);
        puckArrowPaint.setStyle(Paint.Style.FILL);

        speedFillPaint.setColor(Color.WHITE);
        speedFillPaint.setStyle(Paint.Style.FILL);
        speedRingPaint.setColor(Color.parseColor("#DC2626"));
        speedRingPaint.setStrokeWidth(6f);
        speedRingPaint.setStyle(Paint.Style.STROKE);
        speedTextPaint.setColor(Color.parseColor("#111111"));
        speedTextPaint.setTextSize(26f);
        speedTextPaint.setTypeface(Typeface.DEFAULT_BOLD);
        speedTextPaint.setTextAlign(Paint.Align.CENTER);

        hudBgPaint.setColor(Color.argb(220, 17, 20, 27));
        hudBgPaint.setStyle(Paint.Style.FILL);
        hudTextPaint.setColor(Color.WHITE);
        hudTextPaint.setTextSize(22f);
        hudTextPaint.setTypeface(Typeface.DEFAULT_BOLD);
        hudTextPaint.setTextAlign(Paint.Align.LEFT);

        mphPillPaint.setColor(Color.argb(225, 15, 18, 25));
        mphPillPaint.setStyle(Paint.Style.FILL);
        mphTextPaint.setColor(Color.WHITE);
        mphTextPaint.setTextSize(26f);
        mphTextPaint.setTypeface(Typeface.DEFAULT_BOLD);
        mphTextPaint.setTextAlign(Paint.Align.CENTER);
        mphUnitPaint.setColor(Color.parseColor("#9CA3AF"));
        mphUnitPaint.setTextSize(15f);
        mphUnitPaint.setTypeface(Typeface.DEFAULT_BOLD);
        mphUnitPaint.setTextAlign(Paint.Align.CENTER);
    }

    public void updateState(UberCarAutoBridge.CarAutoState newState) {
        if (newState != null) {
            this.state = newState;
            renderFrame();
        }
    }

    public void setPanMode(boolean panMode) {
        this.isPanMode = panMode;
        if (!panMode) {
            recenter();
        } else {
            renderFrame();
        }
    }

    public void recenter() {
        panOffsetX = 0f;
        panOffsetY = 0f;
        userZoomOverride = 0f;
        renderFrame();
    }

    @Override
    public void onSurfaceAvailable(@NonNull SurfaceContainer surfaceContainer) {
        synchronized (surfaceLock) {
            this.surface = surfaceContainer.getSurface();
            this.width = surfaceContainer.getWidth();
            this.height = surfaceContainer.getHeight();
        }
        renderFrame();
    }

    @Override
    public void onVisibleAreaChanged(@NonNull Rect visibleArea) {
        synchronized (surfaceLock) {
            this.visibleArea = new Rect(visibleArea);
        }
        renderFrame();
    }

    @Override
    public void onStableAreaChanged(@NonNull Rect stableArea) {
        synchronized (surfaceLock) {
            this.stableArea = new Rect(stableArea);
        }
        renderFrame();
    }

    @Override
    public void onSurfaceDestroyed(@NonNull SurfaceContainer surfaceContainer) {
        synchronized (surfaceLock) {
            this.surface = null;
            this.width = 0;
            this.height = 0;
        }
    }

    @Override
    public void onScroll(float distanceX, float distanceY) {
        if (!isPanMode) return;
        panOffsetX -= distanceX;
        panOffsetY -= distanceY;
        renderFrame();
    }

    @Override
    public void onScale(float focusX, float focusY, float scaleFactor) {
        float current = resolveEffectiveZoom(false, false);
        userZoomOverride = Math.max(28.0f, Math.min(340.0f, current * scaleFactor));
        renderFrame();
    }

    @Override
    public void onFling(float velocityX, float velocityY) {
        if (!isPanMode) return;
        panOffsetX += velocityX * 0.06f;
        panOffsetY += velocityY * 0.06f;
        renderFrame();
    }

    public void renderFrame() {
        synchronized (surfaceLock) {
            if (surface == null || !surface.isValid() || width <= 0 || height <= 0) return;
            Canvas canvas = null;
            try {
                canvas = surface.lockCanvas(null);
                if (canvas != null) {
                    drawMapScene(canvas);
                }
            } catch (Exception ignored) {
            } finally {
                if (canvas != null) {
                    try {
                        surface.unlockCanvasAndPost(canvas);
                    } catch (Exception ignored) {}
                }
            }
        }
    }

    private float resolveEffectiveZoom(boolean isActiveTrip, boolean isOfferPreview) {
        if (userZoomOverride > 0f) return userZoomOverride;
        if (isOfferPreview) {
            double spanX = Math.max(
                Math.abs(state.offerPickupX - state.driverX),
                Math.abs(state.offerDropoffX - state.driverX)
            );
            double spanY = Math.max(
                Math.abs(state.offerPickupY - state.driverY),
                Math.abs(state.offerDropoffY - state.driverY)
            );
            double maxSpan = Math.max(0.8, Math.max(spanX, spanY));
            float fit = (float) (Math.min(width, height) * 0.36 / maxSpan);
            return Math.max(36f, Math.min(200f, fit));
        }
        return isActiveTrip ? 210f : 115f;
    }

    private void drawMapScene(Canvas canvas) {
        canvas.drawRect(0f, 0f, width, height, bgPaint);

        Rect vis = visibleArea != null ? visibleArea : new Rect(0, 0, width, height);
        Rect stab = stableArea != null ? stableArea : vis;

        boolean isActiveTrip = state.tripStage != null
            && !"idle".equals(state.tripStage)
            && !"completed".equals(state.tripStage);
        boolean isOfferPreview = !isActiveTrip && state.hasOffer && state.offerPickupX != 0.0;

        zoomScale = resolveEffectiveZoom(isActiveTrip, isOfferPreview);

        double focusX = state.driverX;
        double focusY = state.driverY;
        if (isOfferPreview && !isPanMode) {
            focusX = (state.driverX + state.offerPickupX + state.offerDropoffX) / 3.0;
            focusY = (state.driverY + state.offerPickupY + state.offerDropoffY) / 3.0;
        }

        float centerX = vis.exactCenterX() + panOffsetX;
        float centerY = vis.exactCenterY()
            + (isActiveTrip && !isPanMode ? vis.height() * 0.16f : vis.height() * 0.06f)
            + panOffsetY;

        float mapRotationDeg = (!isPanMode && !isOfferPreview && (isActiveTrip || state.online))
            ? (float) (-state.driverHeading)
            : 0f;

        canvas.save();
        canvas.rotate(mapRotationDeg, centerX, centerY);

        // 1. Real CartoDB Dark Matter UK street tiles (with fallback road grid beneath)
        drawMovingUkStreetGrid(canvas, centerX, centerY, focusX, focusY);
        drawDarkStreetTiles(canvas, centerX, centerY, focusX, focusY, zoomScale);

        // 2. Surge zones & busy Eats restaurants when idle
        if (!isActiveTrip) {
            drawSurgeZones(canvas, centerX, centerY, focusX, focusY, mapRotationDeg);
            drawBusyRestaurants(canvas, centerX, centerY, focusX, focusY, mapRotationDeg);
        }

        // 3. Incoming offer route preview OR Active trip route + pins
        if (isOfferPreview) {
            drawOfferPreviewRoute(canvas, centerX, centerY, focusX, focusY, mapRotationDeg);
        } else if (isActiveTrip) {
            drawActiveRoute(canvas, centerX, centerY, focusX, focusY, mapRotationDeg);
        }

        // 4. UK Speed & Bus-Lane Cameras
        drawSpeedCameras(canvas, centerX, centerY, focusX, focusY, mapRotationDeg);

        // 5. Driver blue directional navigation puck (always at driverX, driverY)
        float drvSx = centerX + (float) ((state.driverX - focusX) * zoomScale);
        float drvSy = centerY + (float) ((state.driverY - focusY) * zoomScale);
        drawDriverPuck(canvas, drvSx, drvSy, (float) state.driverHeading);

        canvas.restore();

        // 6. Upright HUD Overlays (Speed limit + Live MPH, Camera Alert, Live Cash Meter, Status Pill)
        drawHudOverlays(canvas, stab, isActiveTrip, isOfferPreview);
    }

    private void drawDarkStreetTiles(
        Canvas canvas,
        float cx,
        float cy,
        double focusX,
        double focusY,
        float pxPerUnit
    ) {
        int z = pxPerUnit >= 240f ? 15 : (pxPerUnit >= 95f ? 14 : 13);
        double centerLat = mapToLat(focusY);
        double centerLng = mapToLng(focusX);
        if (centerLat < 49.0 || centerLat > 61.0 || centerLng < -9.0 || centerLng > 3.0) {
            return;
        }

        int n = 1 << z;
        int centerTx = (int) Math.floor(tileXFromLng(centerLng, z));
        int centerTy = (int) Math.floor(tileYFromLat(centerLat, z));

        int rad = 2;
        for (int dx = -rad; dx <= rad; dx++) {
            for (int dy = -rad; dy <= rad; dy++) {
                int tx = centerTx + dx;
                int ty = centerTy + dy;
                if (tx < 0 || tx >= n || ty < 0 || ty >= n) continue;

                double westLng = lngFromTileX(tx, z);
                double eastLng = lngFromTileX(tx + 1, z);
                double northLat = latFromTileY(ty, z);
                double southLat = latFromTileY(ty + 1, z);

                float left = cx + (float) ((lngToMapX(westLng) - focusX) * pxPerUnit);
                float right = cx + (float) ((lngToMapX(eastLng) - focusX) * pxPerUnit);
                float top = cy + (float) ((latToMapY(northLat) - focusY) * pxPerUnit);
                float bottom = cy + (float) ((latToMapY(southLat) - focusY) * pxPerUnit);

                String key = z + "/" + tx + "/" + ty;
                Bitmap bmp = tileCache.get(key);
                if (bmp != null && !bmp.isRecycled()) {
                    RectF dst = new RectF(left - 0.5f, top - 0.5f, right + 0.5f, bottom + 0.5f);
                    canvas.drawBitmap(bmp, null, dst, tilePaint);
                } else {
                    requestTileAsync(key, z, tx, ty);
                }
            }
        }
    }

    private void requestTileAsync(String key, int z, int tx, int ty) {
        if (!inflightTiles.add(key)) return;
        tileExecutor.execute(() -> {
            HttpURLConnection conn = null;
            InputStream is = null;
            try {
                String host = ((tx + ty) % 3 == 0) ? "a" : (((tx + ty) % 3 == 1) ? "b" : "c");
                String urlStr = "https://" + host + ".basemaps.cartocdn.com/dark_all/" + z + "/" + tx + "/" + ty + ".png";
                conn = (HttpURLConnection) new URL(urlStr).openConnection();
                conn.setConnectTimeout(4500);
                conn.setReadTimeout(5000);
                conn.setRequestProperty("User-Agent", "UberDriverUK-AndroidAuto/1.0");
                if (conn.getResponseCode() == 200) {
                    is = conn.getInputStream();
                    Bitmap bmp = BitmapFactory.decodeStream(is);
                    if (bmp != null) {
                        tileCache.put(key, bmp);
                        renderFrame();
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (is != null) {
                    try { is.close(); } catch (Exception ignored) {}
                }
                if (conn != null) {
                    conn.disconnect();
                }
                inflightTiles.remove(key);
            }
        });
    }

    private void drawMovingUkStreetGrid(Canvas canvas, float cx, float cy, double drvX, double drvY) {
        double spacingUnits = 0.65;
        double spanUnits = Math.max(width, height) / (double) Math.max(20f, zoomScale);
        double startUx = Math.floor((drvX - spanUnits) / spacingUnits) * spacingUnits;
        double endUx = drvX + spanUnits + spacingUnits;
        for (double ux = startUx; ux <= endUx; ux += spacingUnits) {
            float sx = cx + (float) ((ux - drvX) * zoomScale);
            boolean major = Math.abs(Math.round(ux / spacingUnits)) % 3 == 0;
            canvas.drawLine(sx, cy - (float) (spanUnits * zoomScale), sx, cy + (float) (spanUnits * zoomScale), major ? majorRoadPaint : minorRoadPaint);
        }

        double startUy = Math.floor((drvY - spanUnits) / spacingUnits) * spacingUnits;
        double endUy = drvY + spanUnits + spacingUnits;
        for (double uy = startUy; uy <= endUy; uy += spacingUnits) {
            float sy = cy + (float) ((uy - drvY) * zoomScale);
            boolean major = Math.abs(Math.round(uy / spacingUnits)) % 3 == 0;
            canvas.drawLine(cx - (float) (spanUnits * zoomScale), sy, cx + (float) (spanUnits * zoomScale), sy, major ? majorRoadPaint : minorRoadPaint);
        }
    }

    private void drawSurgeZones(Canvas canvas, float cx, float cy, double focusX, double focusY, float mapRotationDeg) {
        try {
            JSONArray arr = new JSONArray(state.surgePointsJson != null ? state.surgePointsJson : "[]");
            for (int i = 0; i < arr.length(); i++) {
                JSONArray item = arr.optJSONArray(i);
                if (item == null || item.length() < 3) continue;
                float sx = cx + (float) ((item.optDouble(0) - focusX) * zoomScale);
                float sy = cy + (float) ((item.optDouble(1) - focusY) * zoomScale);
                String label = item.optString(2, "£+3");
                float radius = Math.max(42f, zoomScale * 0.42f);
                canvas.drawCircle(sx, sy, radius, surgeFillPaint);
                canvas.drawCircle(sx, sy, radius, surgeStrokePaint);
                canvas.save();
                canvas.rotate(-mapRotationDeg, sx, sy);
                canvas.drawText(label, sx, sy + 8f, surgeTextPaint);
                canvas.restore();
            }
        } catch (Exception ignored) {}
    }

    private void drawBusyRestaurants(Canvas canvas, float cx, float cy, double focusX, double focusY, float mapRotationDeg) {
        try {
            JSONArray arr = new JSONArray(state.busyRestaurantsJson != null ? state.busyRestaurantsJson : "[]");
            for (int i = 0; i < arr.length(); i++) {
                JSONArray item = arr.optJSONArray(i);
                if (item == null || item.length() < 3) continue;
                float sx = cx + (float) ((item.optDouble(0) - focusX) * zoomScale);
                float sy = cy + (float) ((item.optDouble(1) - focusY) * zoomScale);
                String name = item.optString(2, "Eats");

                canvas.drawCircle(sx, sy, 15f, eatsFillPaint);
                canvas.drawCircle(sx, sy, 15f, eatsStrokePaint);

                canvas.save();
                canvas.rotate(-mapRotationDeg, sx, sy);
                float tw = smallLabelPaint.measureText(name);
                RectF bg = new RectF(sx - tw / 2f - 10f, sy + 18f, sx + tw / 2f + 10f, sy + 44f);
                canvas.drawRoundRect(bg, 10f, 10f, labelPillPaint);
                canvas.drawText(name, sx, sy + 37f, smallLabelPaint);
                canvas.restore();
            }
        } catch (Exception ignored) {}
    }

    private void drawSpeedCameras(Canvas canvas, float cx, float cy, double focusX, double focusY, float mapRotationDeg) {
        try {
            JSONArray arr = new JSONArray(state.speedCamerasJson != null ? state.speedCamerasJson : "[]");
            for (int i = 0; i < arr.length(); i++) {
                JSONArray item = arr.optJSONArray(i);
                if (item == null || item.length() < 3) continue;
                float sx = cx + (float) ((item.optDouble(0) - focusX) * zoomScale);
                float sy = cy + (float) ((item.optDouble(1) - focusY) * zoomScale);
                String limit = item.optString(2, "30");

                canvas.save();
                canvas.rotate(-mapRotationDeg, sx, sy);
                canvas.drawCircle(sx, sy, 16f, speedFillPaint);
                canvas.drawCircle(sx, sy, 14f, speedRingPaint);
                Paint camTxt = new Paint(speedTextPaint);
                camTxt.setTextSize(14f);
                canvas.drawText(limit, sx, sy + 5f, camTxt);
                canvas.restore();
            }
        } catch (Exception ignored) {}
    }

    private void drawOfferPreviewRoute(Canvas canvas, float cx, float cy, double focusX, double focusY, float mapRotationDeg) {
        try {
            // Line from driver to pickup
            float drvX = cx + (float) ((state.driverX - focusX) * zoomScale);
            float drvY = cy + (float) ((state.driverY - focusY) * zoomScale);
            float pkX = cx + (float) ((state.offerPickupX - focusX) * zoomScale);
            float pkY = cy + (float) ((state.offerPickupY - focusY) * zoomScale);
            canvas.drawLine(drvX, drvY, pkX, pkY, offerRoutePaint);

            JSONArray arr = new JSONArray(state.offerRoutePointsJson != null ? state.offerRoutePointsJson : "[]");
            if (arr.length() >= 2) {
                Path routePath = new Path();
                for (int i = 0; i < arr.length(); i++) {
                    JSONArray pt = arr.optJSONArray(i);
                    if (pt == null || pt.length() < 2) continue;
                    float sx = cx + (float) ((pt.optDouble(0) - focusX) * zoomScale);
                    float sy = cy + (float) ((pt.optDouble(1) - focusY) * zoomScale);
                    if (i == 0) routePath.moveTo(sx, sy);
                    else routePath.lineTo(sx, sy);
                }
                routeCasingPaint.setColor(Color.parseColor("#0B2559"));
                routeLinePaint.setColor(Color.parseColor("#276EF1"));
                canvas.drawPath(routePath, routeCasingPaint);
                canvas.drawPath(routePath, routeLinePaint);
            }
        } catch (Exception ignored) {}

        if (state.offerPickupX != 0.0 && state.offerPickupY != 0.0) {
            float sx = cx + (float) ((state.offerPickupX - focusX) * zoomScale);
            float sy = cy + (float) ((state.offerPickupY - focusY) * zoomScale);
            drawMapPin(canvas, sx, sy, Color.parseColor("#276EF1"), "P", mapRotationDeg);
        }
        if (state.offerDropoffX != 0.0 && state.offerDropoffY != 0.0) {
            float sx = cx + (float) ((state.offerDropoffX - focusX) * zoomScale);
            float sy = cy + (float) ((state.offerDropoffY - focusY) * zoomScale);
            drawMapPin(canvas, sx, sy, Color.parseColor("#05944F"), "D", mapRotationDeg);
        }
    }

    private void drawActiveRoute(Canvas canvas, float cx, float cy, double focusX, double focusY, float mapRotationDeg) {
        boolean isEnroute = "enroute".equals(state.tripStage)
            || "stop_wait".equals(state.tripStage)
            || "dropoff_arrived".equals(state.tripStage);
        routeCasingPaint.setColor(isEnroute ? Color.parseColor("#044926") : Color.parseColor("#0B2559"));
        routeLinePaint.setColor(isEnroute ? Color.parseColor("#05944F") : Color.parseColor("#276EF1"));

        try {
            JSONArray arr = new JSONArray(state.routePointsJson != null ? state.routePointsJson : "[]");
            int len = arr.length();
            if (len >= 2) {
                Path routePath = new Path();
                for (int i = 0; i < len; i++) {
                    JSONArray pt = arr.optJSONArray(i);
                    if (pt == null || pt.length() < 2) continue;
                    float sx = cx + (float) ((pt.optDouble(0) - focusX) * zoomScale);
                    float sy = cy + (float) ((pt.optDouble(1) - focusY) * zoomScale);
                    if (i == 0) routePath.moveTo(sx, sy);
                    else routePath.lineTo(sx, sy);
                }
                canvas.drawPath(routePath, routeCasingPaint);
                canvas.drawPath(routePath, routeLinePaint);

                // Realistic amber/red traffic segment overlay when delayed or in peak rush
                boolean hasTraffic = state.trafficAlertText != null && !state.trafficAlertText.isEmpty();
                if (len >= 6) {
                    int segStart = (int) Math.floor(len * 0.42);
                    int segEnd = Math.min(len - 1, segStart + Math.max(2, len / 6));
                    Path trafficPath = new Path();
                    for (int i = segStart; i <= segEnd; i++) {
                        JSONArray pt = arr.optJSONArray(i);
                        if (pt == null || pt.length() < 2) continue;
                        float sx = cx + (float) ((pt.optDouble(0) - focusX) * zoomScale);
                        float sy = cy + (float) ((pt.optDouble(1) - focusY) * zoomScale);
                        if (i == segStart) trafficPath.moveTo(sx, sy);
                        else trafficPath.lineTo(sx, sy);
                    }
                    canvas.drawPath(trafficPath, hasTraffic ? trafficRedPaint : trafficAmberPaint);
                }
            }
        } catch (Exception ignored) {}

        if (!isEnroute && state.pickupX != 0.0 && state.pickupY != 0.0) {
            drawMapPin(canvas, cx + (float) ((state.pickupX - focusX) * zoomScale), cy + (float) ((state.pickupY - focusY) * zoomScale), Color.parseColor("#276EF1"), "P", mapRotationDeg);
        }
        if (state.hasStopCoords && !state.activeStopVisited && state.stopX != 0.0 && state.stopY != 0.0) {
            drawMapPin(canvas, cx + (float) ((state.stopX - focusX) * zoomScale), cy + (float) ((state.stopY - focusY) * zoomScale), Color.parseColor("#F59E0B"), "S", mapRotationDeg);
        }
        if (state.dropoffX != 0.0 && state.dropoffY != 0.0) {
            drawMapPin(canvas, cx + (float) ((state.dropoffX - focusX) * zoomScale), cy + (float) ((state.dropoffY - focusY) * zoomScale), Color.parseColor("#05944F"), "D", mapRotationDeg);
        }
    }

    private void drawMapPin(Canvas canvas, float x, float y, int color, String letter, float mapRotationDeg) {
        canvas.save();
        canvas.rotate(-mapRotationDeg, x, y);
        pinPaint.setColor(Color.WHITE);
        canvas.drawCircle(x, y, 23f, pinPaint);
        pinPaint.setColor(color);
        canvas.drawCircle(x, y, 18f, pinPaint);
        canvas.drawText(letter, x, y + 8f, pinLabelPaint);
        canvas.restore();
    }

    private void drawDriverPuck(Canvas canvas, float cx, float cy, float headingDeg) {
        canvas.save();
        canvas.translate(cx, cy);
        canvas.rotate(headingDeg);

        canvas.drawCircle(0f, 0f, 26f, puckRingPaint);
        canvas.drawCircle(0f, 0f, 21f, puckFillPaint);

        Path arrow = new Path();
        arrow.moveTo(0f, -13f);
        arrow.lineTo(10f, 10f);
        arrow.lineTo(0f, 4f);
        arrow.lineTo(-10f, 10f);
        arrow.close();
        canvas.drawPath(arrow, puckArrowPaint);
        canvas.restore();
    }

    private void drawHudOverlays(Canvas canvas, Rect stab, boolean isActiveTrip, boolean isOfferPreview) {
        // Bottom-left: UK Speed Limit roundel + live digital MPH readout
        float leftCursor = stab.left + 44f;
        float badgeY = stab.bottom - 44f;
        int limit = Math.max(20, state.speedLimitMph);
        boolean speeding = state.liveSpeedMph > limit + 1;

        if (isActiveTrip || state.online) {
            canvas.drawCircle(leftCursor, badgeY, 30f, speedFillPaint);
            canvas.drawCircle(leftCursor, badgeY, 27f, speedRingPaint);
            canvas.drawText(String.valueOf(limit), leftCursor, badgeY + 9f, speedTextPaint);

            float mphLeft = leftCursor + 38f;
            RectF mphBox = new RectF(mphLeft, badgeY - 28f, mphLeft + 74f, badgeY + 28f);
            mphPillPaint.setColor(speeding ? Color.parseColor("#B91C1C") : Color.argb(225, 15, 18, 25));
            canvas.drawRoundRect(mphBox, 16f, 16f, mphPillPaint);
            canvas.drawText(String.valueOf(Math.max(0, state.liveSpeedMph)), mphBox.centerX(), mphBox.centerY() + 3f, mphTextPaint);
            mphUnitPaint.setColor(speeding ? Color.WHITE : Color.parseColor("#9CA3AF"));
            canvas.drawText("MPH", mphBox.centerX(), mphBox.bottom - 7f, mphUnitPaint);
            leftCursor = mphBox.right + 14f;
        }

        // Camera proximity alert pill next to speedometer
        if (state.nearbyCameraLabel != null && !state.nearbyCameraLabel.isEmpty()) {
            String camAlert = "CAMERA · " + state.nearbyCameraLabel;
            float camW = hudTextPaint.measureText(camAlert) + 28f;
            RectF camPill = new RectF(leftCursor, badgeY - 22f, leftCursor + camW, badgeY + 22f);
            Paint redBg = new Paint(Paint.ANTI_ALIAS_FLAG);
            redBg.setColor(Color.argb(235, 225, 25, 0));
            canvas.drawRoundRect(camPill, 20f, 20f, redBg);
            canvas.drawText(camAlert, camPill.left + 14f, camPill.centerY() + 8f, hudTextPaint);
        }

        // Live Cash Taxi Meter pill or Destination Mode pill (bottom-right above status pill)
        float right = stab.right - 16f;
        float bottom = stab.bottom - 16f;

        if (isActiveTrip && state.isCashJob && state.liveMeterFareText != null && !state.liveMeterFareText.isEmpty()) {
            String meterTxt = "CASH METER · " + state.liveMeterFareText;
            float mW = hudTextPaint.measureText(meterTxt) + 32f;
            RectF mPill = new RectF(right - mW, bottom - 102f, right, bottom - 56f);
            Paint greenBg = new Paint(Paint.ANTI_ALIAS_FLAG);
            greenBg.setColor(Color.argb(235, 5, 148, 79));
            canvas.drawRoundRect(mPill, 22f, 22f, greenBg);
            canvas.drawText(meterTxt, mPill.left + 16f, mPill.centerY() + 8f, hudTextPaint);
        } else if (isOfferPreview) {
            String previewTxt = state.offerPayPerMileText != null && !state.offerPayPerMileText.isEmpty()
                ? ("P → D ROUTE · " + state.offerPayPerMileText)
                : "P → D ROUTE PREVIEW";
            float pW = hudTextPaint.measureText(previewTxt) + 32f;
            RectF pPill = new RectF(right - pW, bottom - 102f, right, bottom - 56f);
            Paint blueBg = new Paint(Paint.ANTI_ALIAS_FLAG);
            blueBg.setColor(Color.argb(235, 39, 110, 241));
            canvas.drawRoundRect(pPill, 22f, 22f, blueBg);
            canvas.drawText(previewTxt, pPill.left + 16f, pPill.centerY() + 8f, hudTextPaint);
        }

        // Bottom-right main driver status pill
        String statusText;
        int dotColor;
        if (state.isOnBreak) {
            statusText = "BREAK · " + state.city + " · " + state.earningsText;
            dotColor = Color.parseColor("#F59E0B");
        } else if (state.online) {
            statusText = "ONLINE · " + state.city + " · " + state.earningsText;
            dotColor = Color.parseColor("#276EF1");
        } else {
            statusText = "OFFLINE · " + state.city + " · " + state.earningsText;
            dotColor = Color.parseColor("#9CA3AF");
        }

        float textW = hudTextPaint.measureText(statusText);
        float pillW = textW + 44f;
        float pillH = 46f;
        RectF pill = new RectF(right - pillW, bottom - pillH, right, bottom);
        canvas.drawRoundRect(pill, 23f, 23f, hudBgPaint);

        Paint dotPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        dotPaint.setColor(dotColor);
        canvas.drawCircle(pill.left + 20f, pill.centerY(), 6f, dotPaint);
        canvas.drawText(statusText, pill.left + 34f, pill.centerY() + 8f, hudTextPaint);
    }

    private static double mapToLat(double uy) {
        return LAT_MAX - (uy - TOP_Y) / PX_PER_LAT;
    }

    private static double mapToLng(double ux) {
        return CENTER_LNG + (ux - CENTER_X) / PX_PER_LNG;
    }

    private static double latToMapY(double lat) {
        return TOP_Y + (LAT_MAX - lat) * PX_PER_LAT;
    }

    private static double lngToMapX(double lng) {
        return CENTER_X + (lng - CENTER_LNG) * PX_PER_LNG;
    }

    private static double tileXFromLng(double lng, int z) {
        return ((lng + 180.0) / 360.0) * (1 << z);
    }

    private static double tileYFromLat(double lat, int z) {
        double rad = Math.toRadians(lat);
        return ((1.0 - Math.log(Math.tan(rad) + 1.0 / Math.cos(rad)) / Math.PI) / 2.0) * (1 << z);
    }

    private static double lngFromTileX(double tx, int z) {
        return (tx / (double) (1 << z)) * 360.0 - 180.0;
    }

    private static double latFromTileY(double ty, int z) {
        double n = Math.PI - 2.0 * Math.PI * ty / (double) (1 << z);
        return Math.toDegrees(Math.atan(Math.sinh(n)));
    }
}
