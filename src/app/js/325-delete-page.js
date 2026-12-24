/* ---------- The page "Delete your account" (v62) ----------
   app.html#delete, readable without signing in: the way in the app, the way by email, what goes and what stays. The app stores ask for such
   a page. It must say what the database does: before_account_deleted and cleanup_old_data in the newest update that has them. */
function renderDeletePage(){
  const keep = timing("cleanupDays")+" days", year = Math.round(timing("reportKeepDays")/365) === 1 ? "a year" : timing("reportKeepDays")+" days", row = (what, why, long) => '<tr><td>'+what+'</td><td>'+why+'</td><td>'+long+'</td></tr>';
  paint($("#deleteBody"), '<h1 class="page-title" id="deleteTitle" tabindex="-1">Delete your account</h1><p class="updated">How to delete your account in Travel Saathi, the app and website at travelsaathi.site.</p>'+
    inShort('In Profile your account is deleted at once. A little stays for a while, mostly to keep other students safe. It’s listed below.')+
    '<h2>In the app</h2><ol><li>Sign in and open Profile.</li><li>In Settings, under Your data, tap <b>Delete my account</b>. There you can also download your data first.</li><li>Type DELETE and confirm.</li></ol>'+
    (me ? !hasFeature("yourData") ? "" : '<div class="cta-row"><a class="btn btn-ghost" href="#profile">'+ic("user",16)+'Open Profile</a><button class="btn btn-danger" type="button" id="delOpen">'+ic("x",16)+'Delete my account</button></div>'
      : waitingForMe() ? "" : '<div class="cta-row"><button class="btn btn-primary" type="button" id="delSignIn">Sign in</button></div>')+
    '<h2>By email</h2><p>If you can’t sign in, or if your account is suspended, write to <a href="mailto:slamshorts33@gmail.com?subject=Delete%20my%20account">slamshorts33@gmail.com</a> from your UPES email address. We delete your account within 30 days.</p>'+
    '<h2>What goes at once</h2><ul><li>Your profile: name, UPES email, campus, gender, phone number, emergency contact and settings.</li><li>Your sign-in, on every device.</li><li>Your messages, ride history, thanks, alerts and notifications.</li>'+
      '<li>Pools still to come: the ones you host are cancelled, and their riders get a notice. In other pools your seat becomes free.</li></ul>'+
    '<h2>What stays for a while, and why</h2><div class="doc-table-wrap"><table><thead><tr><th>What</th><th>Why</th><th>How long</th></tr></thead><tbody>'+
      row('Rides you shared: the way, the time and your share of a fare plan, without your name, your messages, your note or an exact address', 'They’re your co-riders’ rides, too.', 'Until '+keep+' after the trip. The way and the day stay in their ride history for 400 days.')+
      row('Your name and UPES email, if you ever shared a pool or somebody reported you', 'So that a co-rider can still report a problem. Only the site owner can see them.', 'For '+keep+', or as long as a report about you is kept.')+
      row('Reports about you, and reports you sent. The ones you sent stay without your name', 'To act on misuse.', 'For up to '+year+'.')+
      row('A scrambled copy of your email and gender, which can be compared but not read. Blocks between you and other students, and the dates on which you changed your gender', 'If you sign up again, blocks and the rule for women-only pools still count.', 'For '+year+'.')+
      row('That an account was suspended', 'So that nobody gets a fresh start that way.', 'Until the suspension is lifted.')+
    '</tbody></table></div>'+
    '<p>Suggestions you sent through our form, and emails we’ve sent you, aren’t linked to your account: email us if they should go, too. Supabase, the service that runs our database and the sign-in, keeps technical logs of its own, for example of sign-ins.</p>'+
    '<h2>Signing up again</h2><p>You can, with the same UPES email. You start from zero: no rides, no thanks. Blocks, reports and a suspension still count.</p>'+
    '<h2>More</h2><p>Everything we collect, and why, is in our <a href="#privacy">privacy policy</a>.</p>');
}
$("#deleteBody").addEventListener("click", e => {
  if (e.target.closest("#delOpen")){ if (me) openDelete(); }
  else if (e.target.closest("#delSignIn")) requireSignIn(() => { if (me && state.view === "delete") openDelete(); }, {say:"Sign in with your UPES email to delete your account."});
});
