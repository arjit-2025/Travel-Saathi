/* ---------- CO2 method ---------- */
function openCo2Info(){
  const row = (a,b,c,d) => '<tr><td>'+a+'</td><td>'+b+'</td><td>'+c+'</td><td>'+d+'</td></tr>';
  openDialog(ic("leaf",22)+" How we estimate CO₂",
    '<p style="margin:0 0 12px">We compare a pool with everyone in it taking their own cab for the same trip.</p>'+
    '<div class="summary"><p class="big">CO₂ avoided = (riders − 1) × trip distance × cab emissions per km</p><p class="hint" style="margin-top:4px">Your share = trip distance × cab emissions per km × (1 − 1 ÷ riders).</p></div>'+
    '<div class="co2-table-wrap"><table class="co2-table"><thead><tr><th>Trip</th><th>ISBT</th><th>Station</th><th>Airport</th></tr></thead><tbody>'+
      row("Bidholi campus","23 km","18 km","48 km")+row("Kandoli campus","20 km","17 km","45 km")+'</tbody></table></div>'+
    '<p class="hint">For campus trips to ISBT, the station or the airport we use UPES’s published approximate road distances. For any other trip we estimate the road distance as 1.3 × the straight-line distance between the two places on the map. Emissions per km: auto 0.11 kg, sedan 0.13 kg, SUV 0.18 kg. Auto and sedan figures follow India GHG Program factors for three-wheelers and small cars; the SUV figure is our assumption.</p>'+
    '<p class="proto">These are estimates for motivation, not measurements.</p>'+
    '<div class="dlg-foot"><button class="btn btn-primary" type="button" data-close>Got it</button></div>');
}

