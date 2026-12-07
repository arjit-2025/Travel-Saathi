# src/app/ (builds site/app.html) map

Made by `tools/build.py` on every build; don't edit by hand. Pieces are glued in this order into the page.

## js

| file | lines | inside |
| --- | ---: | --- |
| js/000-config.js | 7 | ; vars: SUPABASE_URL, SUPABASE_KEY, LIVE_FALLBACK, MAP_MODE, LIVE, reduce, MIN |
| js/010-icons.js | 49 | ic, hydrateIcons; vars: ICONS |
| js/020-data.js | 136 | mkPlace, placeFromKey, legacyEnds, rowEnd, spot, kmBetween, near, routeMatches, sameRoute, shortName, clip, roadKm, distOf, co2For, co2Full, co2Now, myCo2, kg, U, nm, firstName, initials, colorFor, avatar, roundUp10, inMin, mk, M, S; vars: PLACES, PLACE_KEYS, SPOTS, SPOT_ALIAS, CABS, BAGS, DIST, EF, COLORS, users, me, now0, seq, pools, activity, state, startForm |
| js/030-utils.js | 61 | esc, pad, normCode, cap, free, isLeft, poolStatus, featureOn, featureKnown, emailsReady, joinEmailsReady, loadFeatures, hasFeature, timing, chatGrace, chatOpen, isDeparted, ends, slotOf, fmt12, fmt24, dayKey, fmtDay, ago, rupees, isoDate, findPool, isMember, routeText, visible, openPools, pastPools, myPools, hostLine; vars: $, $$, TIMING_DEFAULTS |
| js/040-toasts.js | 38 | toast, burst, burstCenter, countUp, countUpKg |
| js/050-notifications.js | 65 | notify, readKey, readMap, markRead, saveNotifs, loadNotifs, bellItems, renderBell |
| js/060-topbar-nav.js | 26 | renderTop; vars: NAV |
| js/070-router.js | 24 | go, route, show, renderView; vars: VIEWS |
| js/080-pool-card.js | 34 | poolCard, emptyState |
| js/090-explore.js | 40 | greeting, renderExplore; vars: routeGroups |
| js/100-departure-board.js | 72 | boardData, scramble, flip, ensureRows, renderDeparture, alternateBoard, paintScene; vars: boardMode, boardReady, CHARS |
| js/110-places-maps.js | 232 | syncPickers, leafletReady, searchDown, setSearch, renderStartHint, spotMatches, photonPlace, photonGet, placeSuggest, placeAt, picker, startMap, pinDropped, movePin, placeFields, alertPlacesError; vars: MAPS, PICK, PHOTON, SEARCH_DOWN, SMAP |
| js/120-find.js | 62 | chipRow, mapsUrl, renderFind, animateRoute |
| js/130-start.js | 72 | renderStart, readStart, renderPreview, addStop, publishPool |
| js/140-join-leave-share.js | 72 | openDialog, closeDialog, dialogIs, dialogStillMine, dialogBusy, joinPool, doJoin, leavePool, poolLink, shareText; vars: dlgTicket, WA_ICON, IG_ICON |
| js/150-story-image.js | 179 | loadQr, loadImg, rrect, fitText, makeStory, saveBlob, sharePool; vars: qrLoading, isPhone |
| js/160-push.js | 147 | isStandalone, isIOS, pushSupported, pushState, b64uBytes, sameServerKey, pushPrefGet, pushPrefSet, pushFlag, pushFlagsMigrate, pushSubscribeNow, pushInit, pushMaybeAsk, pushKey, pushSave, pushErr, pushTurnOn, pushTurnOff, pushTest, pushCardHtml, bindPushCard, renderPushBits; vars: PUSH |
| js/170-rush.js | 71 | nearCampus, rushDays, daysUntil, renderRush; vars: rushDir, rushShown |
| js/180-wrapped.js | 190 | wrapYear, demoRides, loadMyRides, wrapStats, renderWrapEntry, openWrap, closeWrap, wrapGo, renderWrap, wrapShare, makeWrapImage; vars: wrapState, ridesCache |
| js/190-aris.js | 43 | celebrateFull, closeArisPop, flushAris, checkNewlyFull; vars: arisPopPool, fullSeen, fullSeenUid, arisWaiting |
| js/200-shared-links.js | 17 | openSharedPool; vars: sharedPool, sharedReady |
| js/210-return-trip.js | 8 | leavesCampus, hasReturn, startReturn, offerReturn, returnBanner |
| js/220-demo-coriders.js | 45 | replyLater, autoReply, simulateJoin |
| js/230-my-rides.js | 45 | renderRides, rideCard |
| js/240-pool-chat.js | 178 | currentBoardPool, renderBoardView, renderChat, paintSending, sendMsg, planState, planKey, draftDiffers, renderSplit; vars: sendBusy |
| js/250-contacts-safety.js | 42 | openContacts, openSafety |
| js/260-profile.js | 78 | renderProfile |
| js/270-notify-alerts.js | 18 | openNotify |
| js/280-co2.js | 13 | openCo2Info |
| js/290-sign-in.js | 51 | siStep, requireSignIn, finishSignIn, signOut; vars: pending |
| js/300-global-actions.js | 20 | - |
| js/310-age-women-check.js | 16 | ageFrom, canWomen, openWomenCheck |
| js/320-policies.js | 50 | docHTML, renderDoc; vars: DOC_DATE, OFFICER, DRAFT |
| js/330-contact.js | 14 | - |
| js/340-theme.js | 28 | themeMode, setTheme, paintThemeBtn; vars: THEME_ICONS, THEME_NEXT, THEME_NAME |
| js/400-live-state.js | 85 | authState, paintResend, setMode, liveRetry, scheduleDeparture, cleanPhone, liveErr, liveBusy, guessName; vars: ME_DEFAULTS, resendTimer, departTimer |
| js/410-live-signin.js | 116 | liveSendCode, liveVerify, liveAfterAuth, liveFetchProfile, liveCreateProfile, phoneCheck, askPhone, liveSignOut, liveSaveProfile |
| js/420-live-load.js | 162 | liveLoad, liveRefresh, boardSig, liveRender; vars: liveLoading, liveAgain |
| js/430-live-realtime.js | 21 | rtOk, liveWatch |
| js/440-live-contacts.js | 37 | liveContacts |
| js/450-live-alerts.js | 46 | alertText, liveAlerts; vars: SLOT_NAMES |
| js/460-live-actions.js | 50 | livePublish, liveJoin, liveLeave, liveSend |
| js/470-live-blocking.js | 24 | liveBlock, liveUnblock |
| js/480-live-settings.js | 13 | liveSavePrefs, liveReport |
| js/490-live-startup.js | 40 | initLive |
| js/990-boot.js | 17 | ; vars: tick, lastOpen |

## css

| file | lines | inside |
| --- | ---: | --- |
| css/000-tokens-base.css | 45 | - |
| css/010-topbar.css | 31 | Top bar |
| css/020-tabbar.css | 10 | Mobile tab bar |
| css/030-buttons.css | 17 | Buttons |
| css/040-views.css | 15 | Views |
| css/050-hero-board.css | 61 | Hero; Departure board; Ticker; Route cards; Chips |
| css/060-pool-cards.css | 65 | Pool cards; Empty state; Safety strip |
| css/070-find.css | 34 | Find |
| css/080-forms-start.css | 76 | Forms; Start |
| css/090-rides.css | 23 | Rides |
| css/100-pool-chat.css | 61 | Pool chat |
| css/110-profile.css | 17 | Profile |
| css/120-dialogs.css | 4 | Dialogs |
| css/130-rush.css | 27 | Going-home rush board (v33) |
| css/140-aris.css | 13 | ARIS (v33) |
| css/150-wrapped.css | 62 | Saathi Wrapped (v33) |
| css/160-toasts.css | 11 | Toasts & confetti |
| css/170-palette-co2.css | 39 | Palette accents & CO2 |
| css/180-style-layer.css | 169 | Travel Saathi: Gen Z layer; chunky buttons; hero; ticker as a tilted tape; section titles; cards: outlined, pop on hover; impact band; search panel + chat; hero choice cards: make the two main actions unmistakable; Find a pool: lime pop card with a hand-drawn "Start here" note; Women-only: pink ever |
| css/190-later-additions.css | 85 | v8; v9: women-only check, age, policies; v17: new-messages pill; v14: fare plan notes, connection strip; v13: loading state while the database answers; v12: top strip, demo note, contact |
