export const FIXTURE_OWNER = 'assessment-phase-2';

export const fixturePeople = [
  { _id: 'mira', displayName: 'Mira' },
  { _id: 'jules', displayName: 'Jules' },
  { _id: 'ren', displayName: 'Ren' },
  { _id: 'ivo', displayName: 'Ivo' },
  { _id: 'sana', displayName: 'Sana' },
] as const;

export const fixtureSites = [
  {
    address: 'harbor.zz',
    authorId: 'mira',
    html: `<!doctype html><title>Morning at the Harbor</title>
      <h1>Morning at the Harbor</h1>
      <p>The harbor wakes under a thin band of light. Gulls turn above the pilings while the tide charts dry in the window of the old signal house.</p>
      <p>Every rope has its own sound against the dock. The keepers mark the water, trade notes, and carry the first basket of the morning toward the market.</p>
      <p>At the edge of town, a path follows the seawall to a place where the stones hold little pools of clear water.</p>
      <p>Start with the <a href="tidepool.zz">low-water notebook</a>, or follow the road inland to <a href="market.zz">the market</a>.</p>`,
  },
  {
    address: 'tidepool.zz',
    authorId: 'mira',
    html: `<!doctype html><title>The Low Water Notebook</title>
      <h1>The Low Water Notebook</h1>
      <p>At low tide, small worlds appear between the stones. A patient observer can spend an hour beside one pool and still miss its quiet changes.</p>
      <p>Green anemones draw in their crowns as a shadow passes. A hermit crab tests the boundary of its borrowed shell, then disappears beneath a ledge flecked with salt.</p>
      <p>On clear mornings, bioluminescence is only a word in the notebook; at night, a soft blue trace follows each disturbed ripple. The water keeps its own record.</p>
      <p>Beyond the breakwater, a forest of kelp bends with the current. Farther down the pier, lanterns guide the late ferry home.</p>
      <p>Read the <a href="kelp.zz">field notes on kelp</a>, or continue to the <a href="lantern.zz">pier lights</a>.</p>`,
  },
  {
    address: 'kelp.zz',
    authorId: 'jules',
    html: `<!doctype html><title>A Forest Below</title>
      <h1>A Forest Below</h1>
      <p>Below the surface, kelp streams north and south with the current. Its long blades make shelter for small fish and cast moving shadows over the pale sand.</p>
      <p>After sunset the water can hold a faint bioluminescence. It gathers around a passing oar, then fades before the boat reaches the outer marker.</p>
      <p>The forest changes with the season. A warm current loosens old fronds; a winter storm folds the canopy close to the rocks. Each visit finds a different arrangement.</p>
      <p>Continue to <a href="weather.zz">the wind station</a>, or follow a charted path toward <a href="reef.zz">the reef census</a>.</p>`,
  },
  {
    address: 'weather.zz',
    authorId: 'jules',
    html: `<!doctype html><title>Reading the Wind</title>
      <h1>Reading the Wind</h1>
      <p>The west wind carries the smell of rain. Cloud bands flatten above the channel, and the barometer falls by a small but steady measure.</p>
      <p>At the weather station, observations are written before they are interpreted. A gull may turn inland; a buoy may ring twice against a rising swell.</p>
      <p>Some evenings the harbor lights blur in the mist. The safest course is not always the shortest one, and old notes can help a crew decide when to wait.</p>
      <p>For now, the distant address <a href="storm-signal.zz">storm signal</a> has no station, but the channel remains open. Compare today's readings with the <a href="archive.zz">breakwater logs</a>.</p>`,
  },
  {
    address: 'archive.zz',
    authorId: 'ren',
    html: `<!doctype html><title>Logs from the Breakwater</title>
      <h1>Logs from the Breakwater</h1>
      <p>The breakwater log records ordinary mornings as carefully as storms. A date, a wind direction, and a short note about the color of the water can become useful years later.</p>
      <p>One winter entry describes bioluminescence along the outer stones, a blue seam that appeared only where the waves broke. The writer left no explanation, only a careful map of the light.</p>
      <p>Older pages describe repairs, ferry delays, and the names of people who kept the signal lamp burning through a long fog.</p>
      <p>Browse the <a href="lantern.zz">pier lights</a>, or take the path toward the <a href="ferry.zz">channel crossing</a>.</p>`,
  },
  {
    address: 'lantern.zz',
    authorId: 'ren',
    html: `<!doctype html><title>Lights on the Pier</title>
      <h1>Lights on the Pier</h1>
      <p>At dusk the pier lamps come on one at a time. Their warm circles leave dark water between them, and the last lamp marks the turning point for boats returning after sunset.</p>
      <p>The keeper trims each wick and checks the glass for salt. On clear nights, people on the seawall can count the lights without seeing the pier beneath them.</p>
      <p>The ferry passes just beyond the final marker. Its deck lamps move steadily across the channel toward the opposite shore.</p>
      <p>Follow the <a href="ferry.zz">crossing notes</a>, or return to <a href="harbor.zz">the morning harbor</a>.</p>`,
  },
  {
    address: 'ferry.zz',
    authorId: 'ivo',
    html: `<!doctype html><title>Across the Channel</title>
      <h1>Across the Channel</h1>
      <p>The ferry takes twelve minutes to cross when the tide is slack. People bring parcels, weather reports, and questions for the market on the far side.</p>
      <p>From the rail, the channel looks narrow. Below the deck, the current pushes against the hull and carries loose ribbons of kelp past the pilings.</p>
      <p>Regular passengers learn the sounds of the crossing: the engine easing, the ropes tightening, and the landing bell before the ramp comes down.</p>
      <p>Read the <a href="market.zz">Saturday market notes</a>, or look toward the <a href="observatory.zz">night watch</a>.</p>`,
  },
  {
    address: 'market.zz',
    authorId: 'ivo',
    html: `<!doctype html><title>The Saturday Stalls</title>
      <h1>The Saturday Stalls</h1>
      <p>By midmorning the market smells of citrus peel, wet wool, and bread. Sellers leave a little room between their tables so neighbors can stop and talk.</p>
      <p>A chalkboard lists the day's catch beside jars of preserved sea herbs. The prices change with the weather, but the first cup of tea is always offered freely.</p>
      <p>People arrive from the harbor by foot and from the far shore by ferry. Each route brings a different story about the water.</p>
      <p>Follow a local chart toward the <a href="reef.zz">reef census</a>, or circle back to <a href="harbor.zz">the harbor</a>.</p>`,
  },
  {
    address: 'reef.zz',
    authorId: 'sana',
    html: `<!doctype html><title>Reef Census</title>
      <h1>Reef Census</h1>
      <p>The reef survey begins at the same sheltered notch each spring. Divers count sea stars, note new coral growth, and mark the places where sand has shifted since the previous season.</p>
      <p>Small changes matter more than a single dramatic day. A patch of healthy grass can shelter young fish, while a new crack in the outer ledge may redirect the current.</p>
      <p>Measurements are kept beside sketches so the next team can repeat the route. The record belongs to everyone who works to understand this coast.</p>
      <p>When the light fades, the <a href="observatory.zz">observatory</a> keeps watch. A weathered address called <a href="old-jetty.zz">Old Jetty</a> is not in the chart.</p>`,
  },
  {
    address: 'observatory.zz',
    authorId: 'sana',
    html: `<!doctype html><title>Night Watch</title>
      <h1>Night Watch</h1>
      <p>The observatory window faces the channel and the dark outline of the outer reef. A notebook rests open beside the telescope, ready for cloud cover, moonrise, and passing lights.</p>
      <p>Most nights are quiet. On a clear evening, the keeper can follow the ferry until it becomes a small point over the water, then turn back to the star chart.</p>
      <p>Notes from the night watch help the harbor plan the next morning. A change in wind or a late arrival can matter to every crew on the coast.</p>
      <p>Return to <a href="harbor.zz">the harbor</a>, or compare these notes with the <a href="archive.zz">breakwater archive</a>.</p>`,
  },
] as const;
