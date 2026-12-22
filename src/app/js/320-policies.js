/* ---------- Privacy policy and Terms ---------- */
const DOC_DATE = "10 November 2026", PRIVACY_DATE = "23 December 2026";  // the privacy policy changed on its own date (v44: who sees pool details; v51: what the site owner sees; v52: thanks after a ride, shown once the database has it; v54: gender also picks the colours)
const OFFICER = '<p>Email us at <a href="mailto:slamshorts33@gmail.com">slamshorts33@gmail.com</a>. For ideas and bug reports, you can also use the <a href="https://docs.google.com/forms/d/e/1FAIpQLScIXTt7yc54XhZuvXb10nsQozr3Iw3Jg9WQB0ljkUid7njePA/viewform" target="_blank" rel="noopener">suggestions form</a>.</p>';
const DRAFT = '<div class="draft"><b>Draft.</b> A plain-language starting point, not legal advice.</div>';
function docHTML(kind, asPage){
  const h = (id, text) => asPage ? '<h1 class="page-title" id="'+id+'" tabindex="-1">'+text+'</h1>' : '';
  if (kind === "privacy") return h("privacyTitle","Privacy policy")+'<p class="updated">Last updated '+PRIVACY_DATE+'</p>'+DRAFT+
    '<p>Travel Saathi helps UPES students find other students to share a cab with. This policy explains what we collect, why, who can see it, and how to get it deleted. It’s written to follow India’s Digital Personal Data Protection Act, 2023.</p>'+
    '<h2>Who we are</h2><p>Travel Saathi is an independent student project. It isn’t run by or affiliated with UPES. For anything about your data, email us. The address is under Contact us below.</p>'+
    '<h2>What we collect and why</h2><div class="doc-table-wrap"><table><thead><tr><th>What</th><th>Why</th></tr></thead><tbody>'+
      '<tr><td>University email, name, campus</td><td>To confirm you’re a student and show co-riders who you are.</td></tr>'+
      '<tr><td>That you’re 18 or older</td><td>Travel Saathi is for adults only. You confirm this when you sign up.</td></tr>'+
      '<tr><td>Gender (optional)</td><td>Used only for women-only pools and for the app’s colours: women see the blush look, and can switch to the classic one in Profile.</td></tr>'+
      '<tr><td>Phone number</td><td>Asked when you sign up, so co-riders can reach you at the pickup point. Shown to co-riders on your pool only when you and they both choose to share.</td></tr>'+
      '<tr><td>Pools: pickup and drop-off places, date, time, cab type, luggage, train or flight number, notes</td><td>To match you with students making the same trip. Everyone who opens Travel Saathi sees each pool’s places, day and time. The exact address, train or flight number, notes and host’s name are shown only to signed-in UPES students. Still, pick a public meeting point, not your room.</td></tr>'+
      '<tr><td>Pool chat messages and fare plans</td><td>So your group can coordinate the ride.</td></tr><tr><td>Your ride history</td><td>A short record of each trip you took (date, pickup and drop-off places, cab, how many rode, the fare if one was set), so you can see your stats and Saathi Wrapped. No chat and no co-riders’ names. Only you can see it.</td></tr>'+
      (thanksOn() ? '<tr><td>Thanks after a ride</td><td>When you thank a co-rider: who thanked whom, for which ride, and what went well if you picked it. The person you thank sees your name. Other signed-in students see only how many times someone has been thanked.</td></tr>' : '')+
      '<tr><td>Reports and blocks</td><td>To keep people safe and act on misuse.</td></tr>'+
      '<tr><td>Emergency contact (optional)</td><td>So you can call them quickly during a ride. Only you can see it.</td></tr>'+
      '<tr><td>Alerts you set, which pool messages you’ve read, and your notifications</td><td>To tell you about matching pools and keep your unread count the same on every device.</td></tr>'+
      '<tr><td>Suggestions you send through the form</td><td>Collected with Google Forms and kept in our Google account, so we can improve Travel Saathi.</td></tr>'+
    '</tbody></table></div>'+
    '<h2>What we don’t collect</h2><ul><li>Your live location. We never track rides.</li><li>Payment details. Riders pay each other directly; we never handle money.</li><li>Your phone contacts or ID numbers.</li></ul>'+
    '<h2>Who can see what</h2><ul><li><b>Signed-in students</b> see your name, host count'+(thanksOn() ? ', how many times co-riders have thanked you' : '')+' and the pools you post.</li><li><b>Co-riders on your pool</b> see your pool chat messages, and your phone number only if you both opt in'+(thanksOn() ? '. A co-rider you thank sees your name' : '')+'.</li><li><b>The site owner</b> sees reports, each student’s name, campus, UPES email and when they joined, and which pools each student hosted or joined, only to keep students safe and act on misuse. They never see pool chats, phone numbers or emergency contacts.</li><li><b>No one else.</b> We don’t sell data, share it with advertisers or show ads.</li></ul>'+
    '<h2>How long we keep it</h2><ul><li>Pools, pool chats, fare plans and notifications: deleted '+timing("cleanupDays")+' days after the trip.</li><li>Your ride history'+(thanksOn() ? ' and thanks' : '')+': deleted 400 days after each trip.</li><li>Alerts: deleted when they expire.</li><li>Reports: kept for up to '+Math.round(timing("reportKeepDays")/365)+' year, then deleted, unless needed for an ongoing safety issue.</li><li>Sign-ups that never finish a profile: deleted after '+timing("unfinishedSignupDays")+' days.</li><li>Your account: deleted within 30 days of you asking.</li></ul>'+
    '<h2>Your rights</h2><p>You can ask us to show you a summary of your data, correct it, or delete your account and data. You can withdraw your consent at any time; we’ll stop using your data, though you won’t be able to use Travel Saathi without an account. Email us and we’ll get back to you. If you’re not satisfied, you can complain to the Data Protection Board of India.</p>'+
    '<h2>Contact us</h2>'+OFFICER+'<h2>Under 18s</h2><p>Travel Saathi isn’t for anyone under 18. If we learn an account belongs to someone under 18, we delete it.</p>'+
    '<h2>Security and service providers</h2><p>Your data is protected in transit and access is limited to the people who need it. We use a hosting provider for the database and sign-in, an email provider to send sign-in codes, '+(TURNSTILE_SITE_KEY ? 'Cloudflare Turnstile to check that sign-in requests come from a person and not a bot, ' : '')+'and Google Forms to collect suggestions. We count visits with Vercel Web Analytics, which uses no cookies and doesn’t identify you. They process data only on our instructions. When you search for an address, the words you type go to Photon, a free OpenStreetMap search service, and the map comes from OpenStreetMap; we don’t send them your name or email. We plan to keep all data in India; if that changes, we’ll update this policy first.</p>'+
    '<h2>Changes</h2><p>If we change this policy, we’ll tell you in the app before the change takes effect.</p>';
  return h("termsTitle","Terms of use")+'<p class="updated">Last updated '+DOC_DATE+'</p>'+DRAFT+
    '<p>By creating an account you agree to these terms. Please read them; they’re short.</p>'+
    '<h2>1. What Travel Saathi is</h2><p>A free board where students find other students to share a cab with. We don’t provide rides, drivers or vehicles, we don’t book cabs, and we don’t handle money. Travel Saathi isn’t affiliated with UPES.</p>'+
    '<h2>2. Who can use it</h2><ul><li>You must be 18 or older.</li><li>You must be a current UPES student with an active @stu.upes.ac.in email.</li><li>One account per person, with your real name and accurate details.</li></ul>'+
    '<h2>3. Pools and payments</h2><ul><li>Hosts post honest details: route, time, cab type and seats.</li><li>Fares shown are estimates. Your group agrees who pays what and settles directly, for example by UPI. Travel Saathi isn’t part of that payment and can’t settle disputes about it.</li><li>If you can’t make it, leave the pool as early as you can so others can plan.</li></ul>'+
    '<h2>4. Women-only pools</h2><p>Women-only pools are only for women students. Joining one when you’re not a woman, or helping someone else get in, leads to a permanent ban. Report anyone you think shouldn’t be in a women-only pool from the Safety centre.</p>'+
    '<h2>5. How to behave</h2><ul><li>No harassment, threats, discrimination or unwanted contact.</li><li>No fake profiles or pretending to be someone else.</li><li>No commercial use: drivers, travel agents and businesses can’t advertise or recruit here.</li><li>Don’t share co-riders’ phone numbers or messages outside the pool.</li></ul>'+
    '<h2>6. Safety</h2><p>We don’t monitor rides. Checks confirm a university email and age; they don’t guarantee how anyone behaves. Check the cab’s details before you get in, share your trip with someone you trust, and in an emergency call 112 or the women’s helpline 1091.</p>'+
    '<h2>7. Reports, suspension and appeals</h2><p>We review every report. We may remove pools, suspend or ban accounts that break these terms. If you think we got it wrong, email us and we’ll look again.</p>'+
    '<h2>8. Our responsibility</h2><p>Travel Saathi is provided free and as it is. As far as the law allows, we aren’t responsible for the conduct of riders, drivers or cab companies, or for delays, costs or losses from a shared ride. Nothing here removes rights you have under Indian law that can’t be excluded.</p>'+
    '<h2>9. Leaving</h2><p>You can delete your account at any time. We may close accounts that break these terms.</p>'+
    '<h2>10. Changes and law</h2><p>We’ll tell you in the app before these terms change. These terms are governed by the laws of India.</p>'+
    '<h2>Contact us</h2>'+OFFICER;
}
function renderDoc(kind){ $("#"+kind+"Body").innerHTML = docHTML(kind, true); }
document.addEventListener("click", e => {
  const d = e.target.closest("[data-doc]"); if (!d) return;
  e.preventDefault();
  const kind = d.dataset.doc;
  openDialog(kind==="privacy" ? "Privacy policy" : "Terms of use", docHTML(kind, false)+'<div class="dlg-foot"><button class="btn btn-primary" type="button" data-close>Close</button></div>');
});

