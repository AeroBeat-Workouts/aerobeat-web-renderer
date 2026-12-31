// @ts-check

export { AeroPlayCanvasRenderer, aeroPlayCanvasRendererServiceId, createAeroPlayCanvasRenderer, CURSOR_LOST_DIM_ALPHA, equipmentPoseContractsCommit, xrGloveMetresPerModelUnit } from "./renderer-facade.js";
export { createTransitionCueTimeline, sampleTransitionCue, transitionSignPose } from "./transition-cue-model.js";
export { laneSwitchTiming } from "./lane-switch-timing.js";
export { createArThemeAperture } from "./ar-theme-aperture.js";
export { createThemeMusicSignal } from "./theme-music-signal.js";
export { transitionLabels, transitionPalettes } from "./transition-sign-art.js";
export { defaultGameplayCameraPose, gameplayCameraPoseBounds, normalizeGameplayCameraPose } from "./gameplay-camera-pose.js";
export { gloveGeometry, judgeToPresentationPoint, saberGeometry } from "@aerobeat/web-contracts/equipment-contracts";
export { createTestPresentationConfig, defaultTestPresentationConfig, maximumTestPresentationConfigBytes, normalizeTestPresentationConfig, parseTestPresentationConfig, serializeTestPresentationConfig, testPresentationBounceOffsetY, testPresentationConfigArtifactFilename, testPresentationConfigArtifactMimeType, testPresentationConfigBounds, testPresentationConfigSchema, testPresentationConfigVersion, testPresentationEasings, testPresentationSkyModes, testPresentationSkyOffsetY } from "./test-presentation-config.js";
export { createGameplayVisualExperimentConfig, defaultGameplayVisualExperimentConfig, gameplayGuidanceBandModes, gameplayVisualExperimentConfigBounds, gameplayVisualExperimentConfigSchema, gameplayVisualExperimentConfigVersion, normalizeGameplayVisualExperimentConfig, parseGameplayVisualExperimentConfig, serializeGameplayVisualExperimentConfig } from "./gameplay-visual-experiment-config.js";
export { PlayCanvasGameplayAssetPreloader } from "./gameplay-asset-loader.js";
export { gameplayAssetAuditCommit, gameplayAssetAuditTree, gameplayAssetForRole, gameplayAssetIds, gameplayAssetInventorySha256, gameplayAssetProofSha256, gameplayAssetRawTree, gameplayAssetReleaseVersion, gameplayAssetSet, gameplayAssetSourceCommit, gameplayAssetSourceTree, gameplayAssets, resolveGameplayAssetUrl } from "./gameplay-assets.js";
export { aftermathLaunchVelocity, aftermathObjects, BOMB_EXPLOSION_MAX_ENTRIES, BOMB_EXPLOSION_MS, aftermathPose, aftermathSliceOffsetX, buildGameplaySceneModel, COLLIDER_OVERLAY_CAM_OFFSET_WU, defaultGameplayTimingWindow, defaultRendererThemeTokens, defaultRendererTuning, gameplayIconIds, gameplayWorldGrid, hazardContactEnvelopeIntensity, hazardContactIntensity, hazardVignetteParamsForFrame, hazardWallContactActiveIntensity, hazardWallContactIntensity, hazardWallContactReleasedIntensity, iconRenderPosition, kneeGuideProgress, rendererVisualScaleBounds, timestampToWorldZ, toleranceConeGeometry, worldPositionForCell, xrTrackJoinGeometry } from "./gameplay-scene-model.js";
export { normalizeBrandingIconManifest, normalizeIconAtlasData, rasterizeBrandingIconAtlas } from "./icon-atlas.js";
export { colorTokenToRgba, compactRendererVisualProfile, defaultRendererVisualProfile, normalizeBackgroundProjection, normalizeRendererTheme, normalizeRendererTuning, normalizeRendererVisualProfile, rendererTuningFromVisualProfile, rendererVisualScalesIdentity } from "./visual-profiles.js";
export { computeMediaContentRect, mapNormalizedLandmarkToClipSpace, mapNormalizedLandmarkToViewport, normalizeOverlaySurfaceDescriptor } from "./landmark-mapping.js";
