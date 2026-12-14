# src/app/ (builds site/app.html) map

Made by `tools/build.py` on every build; don't edit by hand. Pieces are glued in this order into the page.

## js

| file | lines | inside |
| --- | ---: | --- |
| js/000-config.js | 10 | ; vars: SUPABASE_URL, SUPABASE_KEY, LIVE_FALLBACK, TURNSTILE_SITE_KEY, MAP_MODE, LIVE, reduce, MIN |
| js/010-icons.js | 50 | ic, hydrateIcons; vars: ICONS |
| js/020-data.js | 127 | mkPlace, placeFromKey, legacyEnds, rowEnd, spot, kmBetween, near, routeMatches, sameRoute, shortName, clip, roadKm, distOf, co2For, co2Full, co2Now, myCo2, kg, U, nm, firstName, initials, colorFor, avatar, roundUp10, inMin, mk, M, S; vars: PLACES, PLACE_KEYS, SPOTS, SPOT_ALIAS, CABS, BAGS, DIST, EF, COLORS, users, me, now0, seq, pools, state, startForm |
| js/030-utils.js | 64 | esc, pad, normCode, cap, free, isLeft, poolStatus, featureOn, featureKnown, emailsReady, joinEmailsReady, loadFeatures, hasFeature, timing, chatGrace, chatOpen, isDeparted, ends, slotOf, fmt12, fmt24, dayKey, fmtDay, mapsUrl, fullDay, ago, rupees, isoDate, findPool, isMember, routeText, visible, openPools, pastPools, myPools, hostLine; vars: $, $$, TIMING_DEFAULTS |
| js/040-toasts.js | 38 | toast, burst, burstCenter, countUp, countUpKg |
| js/050-notifications.js | 65 | notify, readKey, readMap, markRead, saveNotifs, loadNotifs, bellItems, renderBell |
| js/060-topbar-nav.js | 27 | renderTop; vars: NAV |
| js/070-router.js | 34 | go, route, show, renderView; vars: VIEWS |
| js/080-pool-card.js | 46 | poolCard, tickLeftWords, emptyState |
| js/090-explore.js | 33 | greeting, renderHomeSide, renderExplore |
| js/110-places-maps.js | 232 | syncPickers, leafletReady, searchDown, setSearch, renderStartHint, spotMatches, photonPlace, photonGet, placeSuggest, placeAt, picker, startMap, pinDropped, movePin, placeFields, alertPlacesError; vars: MAPS, PICK, PHOTON, SEARCH_DOWN, SMAP |
| js/120-find.js | 43 | chipRow, dayIso, renderFind |
| js/130-start.js | 71 | renderStart, readStart, renderPreview, addStop, publishPool |
| js/140-join-leave-share.js | 71 | openDialog, closeDialog, dialogIs, dialogStillMine, dialogBusy, joinPool, doJoin, leavePool, poolLink, shareText; vars: dlgTicket, WA_ICON, IG_ICON |
| js/150-story-image.js | 205 | loadQr, loadImg, rrect, fitText, storyFonts, tracking, storyBackdrop, storyBrand, storyHeadline, storyCard, storyQr, storyAris, storyFooter, makeStory, saveBlob, sharePool; vars: qrLoading, STORY, STORY_FONT, isPhone |
| js/160-push.js | 146 | isStandalone, isIOS, pushSupported, pushState, b64uBytes, sameServerKey, pushPrefGet, pushPrefSet, pushFlag, pushFlagsMigrate, pushSubscribeNow, pushInit, pushMaybeAsk, pushKey, pushSave, pushErr, pushTurnOn, pushTurnOff, pushTest, pushCardHtml, bindPushCard, renderPushBits; vars: PUSH |
| js/180-wrapped.js | 170 | wrapYear, demoRides, loadMyRides, wrapStats, renderWrapEntry, openWrap, closeWrap, wrapGo, renderWrap, wrapShare, makeWrapImage; vars: wrapState, ridesCache |
| js/190-aris.js | 43 | celebrateFull, closeArisPop, flushAris, checkNewlyFull; vars: arisPopPool, fullSeen, fullSeenUid, arisWaiting |
| js/200-shared-links.js | 17 | openSharedPool; vars: sharedPool, sharedReady |
| js/210-return-trip.js | 8 | leavesCampus, hasReturn, startReturn, offerReturn, returnBanner |
| js/220-demo-coriders.js | 44 | replyLater, autoReply, simulateJoin |
| js/230-my-rides.js | 45 | renderRides, rideCard |
| js/240-pool-chat.js | 178 | currentBoardPool, renderBoardView, renderChat, paintSending, sendMsg, planState, planKey, draftDiffers, renderSplit; vars: sendBusy |
| js/250-contacts-safety.js | 42 | openContacts, openSafety |
| js/260-profile.js | 83 | renderProfile |
| js/270-notify-alerts.js | 18 | openNotify |
| js/280-co2.js | 13 | openCo2Info |
| js/290-sign-in.js | 53 | siStep, requireSignIn, finishSignIn, signOut; vars: pending |
| js/300-global-actions.js | 20 | - |
| js/310-age-women-check.js | 16 | ageFrom, canWomen, openWomenCheck |
| js/320-policies.js | 50 | docHTML, renderDoc; vars: DOC_DATE, PRIVACY_DATE, OFFICER, DRAFT |
| js/330-contact.js | 14 | - |
| js/340-theme.js | 31 | themeMode, paintThemeBtn, setTheme, themeToast; vars: THEME_ICONS, THEME_NEXT, THEME_NAME |
| js/400-live-state.js | 85 | authState, paintResend, setMode, liveRetry, scheduleDeparture, cleanPhone, liveErr, liveBusy, guessName; vars: ME_DEFAULTS, resendTimer, departTimer |
| js/410-live-signin.js | 122 | liveSendCode, liveVerify, liveAfterAuth, liveFetchProfile, liveCreateProfile, phoneCheck, askPhone, liveSignOut, liveSaveProfile |
| js/415-live-botcheck.js | 53 | botCheckOn, botLoad, botGot, botStart, botToken, botUsed, botStop; vars: BOT |
| js/420-live-load.js | 167 | liveLoad, liveRefresh, boardSig, liveRender; vars: liveLoading, liveAgain |
| js/430-live-realtime.js | 23 | rtOk, liveWatch |
| js/440-live-contacts.js | 37 | liveContacts |
| js/450-live-alerts.js | 46 | alertText, liveAlerts; vars: SLOT_NAMES |
| js/460-live-actions.js | 50 | livePublish, liveJoin, liveLeave, liveSend |
| js/470-live-blocking.js | 24 | liveBlock, liveUnblock |
| js/480-live-settings.js | 13 | liveSavePrefs, liveReport |
| js/490-live-startup.js | 42 | initLive |
| js/990-boot.js | 15 | ; vars: lastOpen, lastDay |

## css

| file | lines | inside |
| --- | ---: | --- |
| css/000-tokens-base.css | 65 | dark mode: only the page goes deep navy, with sand words on it; shadows turn blue so cards still lift off it; weak on purpose (:where): the dark-mode list in 170-look must be able to give a light box that is a link or button its navy words |
| css/010-topbar.css | 44 | Top bar |
| css/020-tabbar.css | 12 | Phone tab bar: Home, Search, Start (centre), Chats, Rides |
| css/030-buttons.css | 36 | Buttons; Chips |
| css/040-views.css | 64 | Pages; Empty state; Footer; Policies; Contact |
| css/050-home.css | 51 | Home (Explore): search first, then your next ride, then what's leaving; Leaving soon: six on a laptop (two full rows), four on phones and tablets; Your next ride: an orange ticket with navy writing (v46), outlined in navy with a hard shadow |
| css/060-pool-cards.css | 77 | Pool card (compact since v41): when and the fare on top, the route, the host and details, then who's in, seats and the action; The route sits in a soft box, with a short line joining pickup and drop-off (v43); Details as plain text (v40): only Women only and a train or flight keep colour; Shared par |
| css/070-find.css | 30 | the cobalt panel, as on Home: edge to edge on phones |
| css/080-forms-start.css | 89 | Forms; Start a pool |
| css/090-rides.css | 23 | My rides |
| css/100-pool-chat.css | 64 | Pool chat |
| css/110-profile.css | 23 | Profile; Appearance (v40): follow the phone, light or dark |
| css/120-dialogs.css | 55 | Dialogs; The bot check (v45): invisible, except Cloudflare's tick box when it isn't sure; CO2 method |
| css/140-aris.css | 9 | ARIS: "Pool full!" |
| css/150-wrapped.css | 40 | Saathi Wrapped: a full-screen story, bolder than the rest of the app on purpose |
| css/160-toasts.css | 14 | Toasts, confetti, loading |
| css/170-look.css | 117 | type: Bricolage everywhere, headings heavy and a little narrow; top bar and tab bar; laptop menu: every tab is its own outlined box; the page you are on is cobalt; the boxed tabs need room: up to 1500px wide the Women-only and name buttons show their icon only; buttons, chips, fields: outlined, with |
