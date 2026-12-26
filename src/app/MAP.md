# src/app/ (builds site/app.html) map

Made by `tools/build.py` on every build; don't edit by hand. Pieces are glued in this order into the page.

## js

| file | lines | inside |
| --- | ---: | --- |
| js/000-config.js | 11 | ; vars: SUPABASE_URL, SUPABASE_KEY, LIVE_FALLBACK, TURNSTILE_SITE_KEY, MAP_MODE |
| js/005-opening.js | 70 | slowLine, libraryHere, loadLibrary, askOpen, savedSignIn, ticketFirst, isStandalone; vars: LIBRARY, LIBRARY_MARK, INSTALL, OPENING |
| js/006-stuck-page.js | 78 | ; vars: PAGE |
| js/008-state.js | 11 | ; vars: LIVE, reduce, MIN |
| js/010-icons.js | 63 | ic, hydrateIcons; vars: ICONS |
| js/020-data.js | 143 | mkPlace, placeFromKey, legacyEnds, rowEnd, spot, kmBetween, near, routeMatches, roadKm, distOf, co2For, co2Full, co2Now, kg, U, isGone, nm, firstName, initials, colorFor, avatar, roundUp10, inMin, mk, M, S; vars: PLACES, PLACE_KEYS, SPOTS, SPOTS_SHOWN, SPOT_ALIAS, CABS, BAGS, DIST, EF, COLORS, users, me, GONE, now0, seq, pools, state, startForm |
| js/030-utils.js | 89 | esc, pad, normCode, cap, free, isLeft, poolStatus, featureKnown, hasFeature, timing, chatGrace, chatOpen, isDeparted, underway, isOver, fieldError, fieldOk, formOk, tabKeep, tabKept, newRef, safely, leavesIn, ends, fmt12, fmt24, dayKey, fmtDay, dayWords, fullDay, commas, mapsUrl, ago, rupees, listed, isoDate, findPool, isMember, routeText, forWomen, visible, openPools, myPools, ridesNearest; vars: $, $$, TIMING_DEFAULTS, RIDE_TIME, WEEKDAYS, MONTHS |
| js/035-paint.js | 85 | paint, cover, keyboardIn, paintList, oneByOne, paintPools, paintTabs, countUpIn; vars: wasAt |
| js/040-toasts.js | 42 | placeToasts, placeNews, toast, burst, burstCenter |
| js/050-notifications.js | 115 | notify, readKey, readMap, markRead, bellItems, bellSeen, noticesRead, noticesOver, onScreen, shortNotice, tellNews, noticeLeads, openNotice, renderBell, closeBell; vars: BELL, SHORT, BELL_ICONS |
| js/060-topbar-nav.js | 28 | renderTop |
| js/070-router.js | 51 | paintTitle, go, route, show, renderView, redraw; vars: VIEWS, HOME_TITLE, TITLES |
| js/080-pool-card.js | 48 | whenHTML, routeHTML, poolCard, emptyState |
| js/085-placeholders.js | 22 | notYet, waitingForMe, ghostLines, ghostCards, ghostRows, ghostPanels, noConnection, waitForBoard, waitForMine, waitForMe |
| js/087-no-signal.js | 40 | offline, device, lowWindow, boardTime, boardAsOf, bandInSight, arisBack, paintNet; vars: MODE_NOTES |
| js/090-explore.js | 47 | greeting, renderHomeSide, renderExplore, womenNote, noWomenPools; vars: START_PROMO |
| js/095-next-ride.js | 37 | ticketHTML, savedTicket, callButton |
| js/110-places-maps.js | 271 | syncPickers, leafletReady, searchDown, setSearch, renderStartHint, spotMatches, photonPlace, photonGet, placeSuggest, placeAt, picker, mapTools, startMap, pinDropped, movePin, placeFields, alertPlacesError; vars: MAPS, PICK, PHOTON, SEARCH_DOWN, ownPlaces, AROUND_HERE, SMAP, TOUCH |
| js/120-find.js | 57 | dayIso, renderFind; vars: CAB_CHIPS |
| js/130-start.js | 123 | startTime, startFrom, keepStart, startKept, renderStart, readStart, renderPreview, addStop, clearStartForm, startFail, startReady, publishPool; vars: START_FIELDS, placesOk |
| js/135-waiting.js | 43 | checkWaiting, studentsWaiting, paintWaiting, holdStill; vars: WAIT, WAIT_DEMO |
| js/140-join-leave-share.js | 103 | openDialog, working, boxError, closeDialog, dialogIs, dialogBusy, joinPool, joinFacts, doJoin, leavePool, poolLink, shareText; vars: dlgTicket, JUST_FULL, WA_ICON, IG_ICON |
| js/150-story-image.js | 206 | loadQr, soon, loadImg, rrect, fitText, storyFonts, tracking, storyBackdrop, storyBrand, storyHeadline, storyCard, storyQr, storyAris, storyFooter, makeStory, saveBlob, sharePool; vars: qrLoading, STORY, STORY_FONT, isPhone |
| js/160-push.js | 179 | isIOS, pushSupported, pushState, b64uBytes, sameServerKey, pushPrefGet, pushPrefSet, pushFlag, pushFlagsMigrate, pushSubscribeNow, fromWorker, ringsOver, pushInit, pushMaybeAsk, pushKey, pushSave, pushErr, pushTurnOn, pushTurnOff, pushTest, pushCardHtml, bindPushCard, renderPushBits; vars: PUSH, CAN_RING |
| js/180-wrapped.js | 173 | wrapYear, demoRides, loadMyRides, ridesNow, rideKm, rideCo2, myWrap, wrapStats, wrapEntryHTML, openWrap, closeWrap, wrapGo, renderWrap, wrapShare, makeWrapImage; vars: wrapState, ridesCache |
| js/190-aris.js | 43 | celebrateFull, closeArisPop, flushAris, checkNewlyFull; vars: arisPopPool, fullSeen, fullSeenUid, arisWaiting |
| js/200-shared-links.js | 53 | openSharedPool, openPool, closeOnLeave, sameTrip, sharedSignIn; vars: sharedPool |
| js/210-return-trip.js | 10 | leavesCampus, hasReturn, startReturn, offerReturn, returnLine |
| js/220-demo-coriders.js | 105 | demoNews, demoLater, replyLater, demoSends, demoSignal, simulateDay, simulatePaid, autoReply, simulateYes, simulateMove, simulateJoin; vars: demoPays, demoMoved |
| js/230-my-rides.js | 83 | renderRides, withHistory, boardRides, earlierRides, finishedRides, withCount, drawRides, rideCard, whoBooks, rideRows, paintSums; vars: RIDES_FRAME, FIND_LINK, NO_RIDES |
| js/235-cancelled.js | 32 | hiddenPools, fellThrough, hidePool, cancelReason, sameWay, cancelledCard; vars: CANCEL_WORDS |
| js/237-change-time.js | 95 | sameTime, noAnswerYet, askedMe, canMove, moveButton, movedTime, movedCard, moveLines, withMoves, moveHere, openMove, moveTo, moveProblem, movedToast, timeWorks, yesToast |
| js/238-ride-day.js | 81 | saysWhere, outNow, rideDay, crewWords, crewTitle, crewFace, crewHTML, crewBar, imHere, cabHere, openLate; vars: RIDE_DAY, SAYS, crewOpen, hereAt |
| js/240-pool-chat.js | 315 | chatReset, keepUnsent, keptOut, unsentBack, boardTab, chatPools, chatOnScreen, currentBoardPool, renderBoardView, tripHTML, quickReplies, renderChat, keepEnd, chatItems, stillOut, sendMsg, showOut, planState, planKey, planDraft, draftDiffers, renderSplit, paintPlan, planSum, planTyped, planClick, planAgree, setPlan, planPropose; vars: CHAT, ONE_COLUMN, BOARD_FRAME, DAY_REPLIES, QUICK_REPLIES, MESSAGE_BOX, roomWatch |
| js/242-pay-share.js | 207 | saysPaid, payState, planNow, canPay, twoSay, payLine, payAsk, payView, payLink, fillCodes, openCode, upiWrong, upiKept, sharesOf, sameForAll, openPaid, takeBack; vars: PAY, FARE_MAX, PAID_LINE, SHARE_LINE, upiShown, payTap, UPI_ID, paidAt |
| js/245-thanks.js | 95 | thanksReset, thanksCount, thanksSent, thanksPeople, canThank, thanksStrip, thanksBar, hearts, thanksCardHTML, thanksLine, showHearts, sendHeart, lastHearts, demoThank; vars: HEARTS, DEMO_THANKS |
| js/250-contacts-safety.js | 86 | contactsOver, shareSwitch, wireAsk, openContacts, ridersWhoLeft, callsHTML, openSafety; vars: shareChosen, ASK_NUMBER, askNumber |
| js/260-profile.js | 129 | renderProfile, profileCard, profileForm, sosCard, dialable, anyPhone, drawSettings, drawMyHistory, saveProfile, addEmergency, removeEmergency; vars: SWITCHES, CHAT_SWITCH, switchHTML, PROFILE_FRAME, switchName, SETTINGS, PHONE_HELP, pfTop |
| js/265-your-data.js | 118 | dataCard, getData, handOver, dataPage, browserWords, pushMaker, demoData, openDelete; vars: DATA_CSS, ACCOUNT_GONE |
| js/270-notify-alerts.js | 27 | alertBox, openNotify; vars: ALERT_SLOTS |
| js/280-co2.js | 13 | openCo2Info |
| js/290-sign-in.js | 90 | siStep, requireSignIn, finishSignIn, goOn, siEnding, signOut, forgetStudent; vars: pending, SIGN, SIGN_HELLO, UPES_MAIL |
| js/300-global-actions.js | 31 | - |
| js/310-women-check.js | 9 | canWomen, openWomenCheck; vars: SAY_WOMEN |
| js/320-policies.js | 82 | docHTML, renderDoc, docsCheck, docsSeen; vars: DOC_DATE, PRIVACY_DATE, NEW_IN, OFFICER, inShort, DOC_LINK, DOCS_NOW |
| js/325-delete-page.js | 28 | renderDeletePage |
| js/327-install-page.js | 173 | linkCode, onAndroid, insideApp, safariHere, iphoneRings, thisApple, installWay, stepsHTML, iphoneFirst, renderInstall, installEnter, installLeave, lookInstalled, askInstall, installNow, sendLink, appCardHTML, renderAppCard; vars: INSTALL_LINK, SHORT_LINK, IN_THE_DEMO, CHROME_LINK, LINK_CODE, APP_ICON, canAsk, inTop, GET_THE_APP, STEP_FIRST, sign, hit, bar, address, reason, REASONS, MORE, HERE, wayOn, thisComputer, copyCard, friendCard, openChrome, smallBrowser, INSTALL_PAGES, DEMO_PHONES, demoPhones |
| js/330-contact.js | 14 | copyWords |
| js/340-theme.js | 30 | themeMode, paintThemeBtn, setTheme, themeToast; vars: THEME_ICONS, THEME_NEXT, THEME_NAME |
| js/345-look.js | 41 | keepLook, keepLookTold, blushOn, paintLook, tellLook, setLook, lookCardHTML; vars: LOOK_BARS, lookPick, lookTold |
| js/350-admin.js | 333 | adminAllowed, admWaiting, admCount, admTo, adminCardHTML, admAv, admWhen, admShort, admNth, admDemo, admDemoPart, admGet, admLoad, adminEnter, renderAdmin, admWait, admFill, admAct, admReport; vars: ADM, DB_NEWEST, ADM_PARTS, ADM_DOW |
| js/400-live-state.js | 149 | authState, makeClient, fetchInTime, noAnswer, endSession, waitFor, inTime, serverPatience, thenDo, reopenCode, codeStep, paintResend, setMode, scheduleDeparture, cleanPhone, liveErr, liveBusy, guessName; vars: ME_DEFAULTS, SESSION, resendTimer, departTimer |
| js/410-live-signin.js | 161 | liveSendCode, liveVerify, liveAfterAuth, liveProfileAgain, liveLoadProfile, liveFetchProfile, liveCreateProfile, phoneCheck, askPhone, liveSignOut, liveSaveProfile; vars: PROFILE_LOST |
| js/415-live-botcheck.js | 53 | botCheckOn, botLoad, botGot, botStart, botToken, botUsed, botStop; vars: BOT |
| js/420-live-load.js | 140 | oneOf, listOf, askBoard, takeBoard, takeNotices, liveLoad, liveRefresh; vars: CHAT_LIMIT, POOL_AND_HOST, MY_POOLS, liveLoading, liveNext |
| js/425-saved-ride.js | 106 | savedSession, savedUser, signInId, dropSaved, keepSoon, keepRide, contactsOf, takeNumbers, askNumbers, savedNumber, whyNoNumbers, savedRide, showSaved; vars: KEPT_CHAT, KEPT_POOLS, SAVED_AFTER, NUMBERS, lastBoard, saving, whoIsIn, askingNumbers, NO_LINE |
| js/430-live-realtime.js | 34 | rtOk, liveListen, liveWatch |
| js/440-live-contacts.js | 47 | contactRows, savedContacts, liveContacts |
| js/450-live-alerts.js | 43 | alertText, liveWaiting, liveAlerts; vars: SLOT_NAMES |
| js/460-live-actions.js | 188 | keepPost, settle, postBack, postHere, livePublish, postNow, postedBefore, keepWhich, published, liveJoin, liveShareNumber, liveLeave, sayWhy, liveSendAll, lookAgain, liveSendAgain, sendLate; vars: postTry, myPosts, formWords, sameSpot, arrived, posting, whyTry, goesLater |
| js/470-live-blocking.js | 24 | liveBlock, liveUnblock |
| js/475-live-thanks.js | 29 | liveThanksLoad, liveThank |
| js/477-live-change-time.js | 16 | liveMove, liveTimeWorks |
| js/480-live-settings.js | 14 | liveSavePrefs, liveReport |
| js/482-live-your-data.js | 23 | liveMyData, liveDelete, forgetAccount, accountGone |
| js/485-live-admin.js | 16 | liveAdminCheck, liveAdminCall |
| js/490-live-startup.js | 140 | initLive, startLive, connect, savedStudent, askFeatures, boardHere, startDone, pause, retry, whenStarted, connected; vars: TRY_AGAIN, tryNow, afterStart, askingFeatures |
| js/990-boot.js | 10 | - |

## css

| file | lines | inside |
| --- | ---: | --- |
| css/000-tokens-base.css | 74 | dark mode: only the page goes deep navy, with sand words on it; shadows turn blue so cards still lift off it; a name or a place can be one very long word: it breaks rather than run out of its card; weak on purpose (:where): the dark-mode list in 170-look must be able to give a light box that is a li |
| css/010-topbar.css | 56 | Top bar; where the bar is too narrow for all of it (large text, small phones), the name gives way: it falls onto a second line, out of sight; a visitor has no notifications (renderTop, and 005-opening before the app is here); phones: the notifications menu hangs under the whole top bar (on the bell  |
| css/020-tabbar.css | 12 | Phone tab bar: Home, Search, Start (centre), Chats, Rides |
| css/030-buttons.css | 33 | Buttons; Chips |
| css/040-views.css | 83 | Pages; the heading of a box: Blocked students, Report a problem, Earlier rides; what a page shows in place of its cards, across the whole row; and a card drawn again where it stands (035-paint): it doesn't come in a second time; Empty state: the words and the button first, ARIS small beside them (v5 |
| css/050-home.css | 58 | Home (Explore): search first, then your next ride, then what's leaving; one column: your next ride comes before the pools, the invitation to start one after them (090-explore); Leaving soon: six on a laptop (two full rows), four on phones and tablets; Your next ride: an orange ticket with navy writi |
| css/060-pool-cards.css | 69 | Pool card (compact since v41): when and the fare on top, the route, the host and details, then who's in, seats and the action; The route sits in a soft box, with a short line joining pickup and drop-off (v43); Details as plain text (v40): only Women only and a train or flight keep colour; on a narro |
| css/065-placeholders.css | 26 | Placeholders while the board loads (v56, 085-placeholders.js); before the app's code has arrived: the icons' and the Sign in button's places, so nothing moves when they come; a link to another page of the app: Home, which is written into the page, waits until the app has read the address |
| css/070-find.css | 44 | the cobalt panel, as on Home: edge to edge on phones |
| css/080-forms-start.css | 106 | Forms; a message at its field (fieldError, 030): between the label and the field, whose outline turns red (170-look); a day or a time that still has to be picked: phones show the empty box as blank; the ending of every UPES address, in the field until there's an @ (siEnding, 290); Start a pool |
| css/085-waiting.css | 7 | Students waiting for a trip: the note on Start (135) |
| css/090-rides.css | 49 | My rides; two cards side by side on a laptop; a pool that was cancelled under me (235): what happened, and what to do now; the way back: one line on a ride, and once in its chat; the three tabs stay on one row, also at 360px; narrow cards: the chat on its own row, the other buttons below it, without |
| css/100-pool-chat.css | 122 | only the messages scroll in a box of their own; the fare plan and the trip are as long as they are (v57); the chat stays in sight while longer trip details scroll by; the trip; the messages; on its way to the server, and one that didn't get there; the fare plan |
| css/105-thanks.css | 31 | Thanks after a ride: a heart beside every co-rider (245-thanks); initials, name and heart are one button; above the messages of the chat: one line. On phones the initials do, so that three co-riders fit beside the words at 360 px; how many thanks: Profile, and the host's in the join box |
| css/107-change-time.css | 28 | Another time for a pool (237-change-time); the question to a rider: a card of its own below the last message, a part of the ride in My rides; what the host sees until everybody has answered; on Home's ticket, under the new time; the host's box; a host's ride has one button more: on phones two and tw |
| css/108-ride-day.css | 76 | Ride day (238-ride-day), and Home's ticket (095-next-ride); who's at the pickup: a face each, with a dot and the words below it; the ticket's buttons, two and two; without a connection: what this phone has saved; the same on top of the chat; where the faces leave no room for the words, the words are |
| css/109-pay-share.css | 61 | Pay your share (242-pay-share); the card on top of the Fare plan tab; the ID has a line of its own: people compare it letter by letter; the code: always dark squares on white, with white around them, or a camera doesn't find it; who has paid; the line above the messages, and the same on a ride in My |
| css/110-profile.css | 31 | Profile; the settings are rows with a thin line in between, not boxes inside a box (v56); Appearance (v40): follow the phone, light or dark |
| css/115-your-data.css | 12 | Your data (v62): the card in Settings, what goes in the box, and the page #delete |
| css/117-install.css | 84 | The install page (v63, 327-install-page); one job: only the logo above, no menu, no tab bar and no footer (<html class="bare">, 005 and 070). In the installed app itself they stay; phones: the panel fills the top of the page from edge to edge, as on Home; what it's good for; the steps: one card with |
| css/120-dialogs.css | 75 | Dialogs; in a long box the words scroll behind the buttons (v57); joining: all the host wrote, and what's worth a second thought; The bot check (v45): invisible, except Cloudflare's tick box when it isn't sure; CO2 method |
| css/140-aris.css | 9 | ARIS: "Pool full!" |
| css/150-wrapped.css | 40 | Saathi Wrapped: a full-screen story, bolder than the rest of the app on purpose |
| css/155-admin.css | 106 | Admin page (v51), only for the site owner; All pools: host and riders |
| css/160-toasts.css | 16 | Toasts, confetti; what others did, under the top bar (placeNews, 040) |
| css/170-look.css | 121 | type: Bricolage everywhere, headings heavy and a little narrow; top bar and tab bar; laptop menu: every tab is its own outlined box; the page you are on is cobalt; the boxed tabs need room: up to 1500px wide the Women-only and name buttons show their icon only; buttons, chips, fields: outlined, with |
| css/172-touch.css | 29 | - |
| css/175-blush.css | 39 | dark mode: a deep plum page with blush words; the boxes keep their light colours, as in the usual look; the big panels and the next-ride ticket are softly shaded, and the cards are rounder; Women only: a solid berry label, so it still stands out on a pink page; plum where the usual look is navy: Saa |
