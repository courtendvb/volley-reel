# The English manual: the same chapters and anchors as the Japanese one in gen.py. gen.py calls build().
# Names of buttons and tabs are the app's own English ones (src/shared/i18n-en.ts).

CH = [
    ('index.html', 'Manual', 'Contents'),
    ('01-start.html', 'Getting started', 'Installing, signing in and the 14-day trial, words used in the app'),
    ('02-import.html', 'Importing matches', 'Putting videos and DVW files into the library'),
    ('03-project.html', 'Making a project', 'Choosing the target team and fitting the court'),
    ('04-find.html', 'Finding plays', 'The play list, filters and the detailed query'),
    ('05-scene.html', 'Scenes and videos', 'Arranging clips by marker and exporting an MP4'),
    ('06-draw.html', 'Drawing on the video', 'Objects and text, timing, slow motion and holds, title cards, slides'),
    ('07-court.html', 'Court overlays', 'The scoreboard, zones, flight paths, heatmaps, set distribution'),
    ('08-data.html', 'Data slides and reports', 'Data slides, presets, match report, analysis'),
    ('09-compare.html', 'Comparison videos', 'Watching two videos side by side'),
    ('10-export.html', 'Export in detail', 'Video settings, what to export, slides and PDF'),
    ('player-views.html', "Player's view", 'Making a video of an attack or a dig as the player saw it'),
    ('11-help.html', 'Troubleshooting', 'Common questions and how to contact us'),
]

UI = {
    'html_lang': 'en', 'manual': 'Manual', 'toc': 'Contents', 'toc_label': 'Chapters', 'prev': 'Previous', 'next': 'Next',
    'pager_label': 'Previous and next chapter', 'site_label': 'Site', 'site': 'Product site', 'download': 'Download',
    'site_page': '../../index.html',
    'lead': 'How to turn DataVolley or VolleyStation scout files and match video into footage for your team meeting. Read from the top and you will reach your first exported video.',
    'note': 'The screens in this manual show fictional scout data of a fictional team, the Riverside Herons. The app has changed a little since they were taken, so some buttons may look different or be elsewhere; the text follows the current app.',
}


def build(shot, site_shot):
    B = {}

    B['01-start.html'] = '''
<h1>1. Getting started</h1>
<p class="m-lead">Install the app, sign in, and learn the words it uses.</p>

<h2 id="install">Installing</h2>
<p>Get the version for your computer from <a href="../../index.html#download">the download section of the product site</a>. Videos and scout files stay on your computer; they are never uploaded.</p>
<h3>Windows</h3>
<ol class="m-steps">
  <li>Press Download, save the installer (<code>syncscout-video-editor-setup-…exe</code>) and open it.</li>
  <li>If "Windows protected your PC" appears, press <span class="ui">More info</span>, then <span class="ui">Run anyway</span>. It appears because the app is not signed yet.</li>
  <li>Follow the steps on screen. SyncScout Video Editor is added to the desktop and the Start menu.</li>
</ol>
<p>When a new version is out, the app tells you at the top of the window. Press <span class="ui">Restart to update</span>, or it updates when you close the app.</p>
<h3>Mac</h3>
<ol class="m-steps">
  <li>Open "About This Mac" in the Apple menu. Download the Apple silicon version if "Chip" says Apple M…, or the Intel version if "Processor" says Intel.</li>
  <li>Open the disk image and drag the app into the Applications folder.</li>
  <li>The first time, open it from System Settings → Privacy &amp; Security → <span class="ui">Open Anyway</span>, because it has no Apple signature yet.</li>
</ol>
<p>The Mac app also tells you at the top of the window when a new version is out, and <span class="ui">Restart to update</span> puts it in. Open the app from the Applications folder: when it runs from the disk image or from where it was downloaded, it can only tell you, and you install the new version from the product site. New versions come out less often for Mac than for Windows.</p>
<h3 id="language">The app's language</h3>
<p><span class="ui">Settings</span> → <span class="ui">Language and display</span> offers 日本語, English, Español, Português (Brasil) and Italiano.</p>

<h2 id="login">Signing in and the 14-day trial</h2>
<p>Without signing in you can import one match and edit with it. Importing a second match and every kind of export need you to sign in.</p>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Without signing in</th><th>Signed in (trial or subscription)</th></tr></thead>
  <tbody><tr>
    <td>Import one match<br>Make and edit projects, scenes and videos with it<br>Make and preview objects, slides and data slides</td>
    <td>Import a second match and more<br>Export videos (MP4)<br>Export slides (PNG, PDF, PowerPoint)<br>Save the match report as PDF</td>
  </tr></tbody>
</table></div>
<ol class="m-steps">
  <li>On the home screen, press <span class="ui">Sign in</span> at the top right, beside the projects.</li>
  <li>Enter your email address, press <span class="ui">Send code</span> and type the code you receive. There is no password. If no code arrives, check your spam folder.</li>
  <li>Choose the team to use.
    <ul class="dots">
      <li><b>New here</b>: <span class="ui">Start the free trial</span> makes your own team, and everything works for 14 days. No card is needed, and nothing is charged automatically when the trial ends. The team ID and passcodes are made for you and sent to your email address (see below).</li>
      <li><b>Already using SyncScout</b>: join with the team ID and either the passcode or the admin passcode your team admin gave you. You use the team's subscription. To manage or cancel it, join with the admin passcode.</li>
    </ul>
  </li>
</ol>
<h3 id="web">Signing in to SyncScout Web</h3>
<p>Starting a trial in the app also makes the team ID, passcode and admin passcode for SyncScout Web (<code>app.syncscout.courtend.net</code>). Showing matches to players and staff, publishing or deleting matches and changing passcodes are done on the web.</p>
<ul class="dots">
  <li><b>By email</b>: the three values and the web address are sent to your email address when the trial starts.</li>
  <li><b>In the app</b>: <span class="ui">SyncScout Web sign-in details</span> on the account screen shows the current values, also after you change them on the web. <span class="ui">Copy</span>, <span class="ui">Open SyncScout Web</span> and <span class="ui">Open the admin page</span> are there too. Only team admins see the passcodes.</li>
</ul>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Value</th><th>Used for</th></tr></thead>
  <tbody>
    <tr><td>Team ID</td><td>Typed with either passcode when signing in on the web.</td></tr>
    <tr><td>Passcode</td><td>Players and staff watch matches on the web with it. Others also join your team in this app with it.</td></tr>
    <tr><td>Admin passcode</td><td>Opens the admin page on the web. Do not give it to players. Whoever joins with it in the app becomes a team admin.</td></tr>
  </tbody>
</table></div>
<p>You can change the team ID and both passcodes to easier ones on the web admin page.</p>
<div class="m-note">
  <strong>When the trial or subscription ends</strong>
  <p>You can no longer add matches, make new projects or export. Projects you made still open and can be edited, and nothing on your computer is deleted. Start a subscription from <span class="ui">Check your plan</span>.</p>
</div>
<div class="m-note">
  <strong>To cancel</strong>
  <p>The team admin or the person who pays uses <span class="ui">Manage plan / cancel</span> on the account screen (<a href="11-help.html#cancel">chapter 12</a>).</p>
</div>
<div class="m-note">
  <strong>At a venue with no internet</strong>
  <p>Your sign-in stays valid for 30 days offline. After that, connect once and open the app to extend it.</p>
</div>

<h2 id="words">Words used in the app</h2>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Word</th><th>Meaning</th></tr></thead>
  <tbody>
    <tr><td><b>Library</b></td><td>The list of imported matches (a video and its DVW). You make one on your computer and every project uses it. Videos and DVW files are not copied; they are used where they are.</td></tr>
    <tr><td><b>Project</b></td><td>One target team and its matches. One project per team works best.</td></tr>
    <tr><td><b>Play</b></td><td>One line of the DVW (serve, reception, attack and so on).</td></tr>
    <tr><td><b>Clip</b></td><td>A short stretch of video cut around a play.</td></tr>
    <tr><td><b>Marker</b></td><td>A number from 1 to 6 given to a clip. A scene groups its clips by marker.</td></tr>
    <tr><td><b>Scene</b></td><td>Clips arranged by marker: one theme you want to show, such as aces or reception errors.</td></tr>
    <tr><td><b>Video</b></td><td>Scenes in order. This is what you export as an MP4, with a title card before each scene.</td></tr>
  </tbody>
</table></div>
'''

    B['02-import.html'] = '''
<h1>2. Importing matches</h1>
<p class="m-lead">Pair each match video with that match's DVW (a DataVolley or VolleyStation scout file) and put them in the library.</p>
<h2 id="library">Choosing the library</h2>
<p>The first time, the app asks for a folder to use as the library. An empty folder becomes a new library; the folder of a library you used before carries on where you left off. <span class="ui">Change library</span> switches later.</p>
<div class="m-note warn">
  <strong>Do not move the videos or DVW files</strong>
  <p>The library does not copy them; it remembers where they are. Moving or renaming a file makes it go missing. Then press <span class="ui">Locate…</span> beside it and choose its new place.</p>
</div>

<h2 id="folders">Importing from folders</h2>
<ol class="m-steps">
  <li>On the home screen, press <span class="ui">Import from folders</span> and choose the folders holding your videos and DVW files.</li>
  <li>The DVW files and videos found are paired by date and team codes. The check column says how each pair was made.</li>
  <li>If a pair is wrong, choose another video on that row. Untick rows you do not want.</li>
  <li>Press the import button.</li>
</ol>
''' + shot('import-scan', 'Importing from folders: each DVW paired with its video.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Check</th><th>Meaning</th></tr></thead>
  <tbody>
    <tr><td>Date and teams</td><td>The date and both team codes matched the file name.</td></tr>
    <tr><td>Date and one team</td><td>The date and one team code matched.</td></tr>
    <tr><td>Date only (check it)</td><td>Only the date matched. Make sure the video is the right one.</td></tr>
    <tr><td>Same folder</td><td>A video in the same folder as the DVW.</td></tr>
    <tr><td>No video</td><td>No video fits. Choose one yourself.</td></tr>
  </tbody>
</table></div>
<p>Naming video files with the date and team codes, like <code>2026-10-10 RSH vs HCF.mp4</code>, gets them paired correctly.</p>

<h2 id="one">Importing one match</h2>
<p>Press <span class="ui">Import one match</span>, then choose the match video and then the scout file (.dvw or .vsm).</p>

<h2 id="notes">Good to know</h2>
<ul class="dots">
  <li><b>Use the DVW that is synchronised with that video.</b> Clips are cut at the times recorded in the DVW, so sync it to the video in DataVolley or VolleyStation first. If the whole match is off by the same amount, fix it in the app with <b>Timing</b> (<a href="11-help.html#timing">chapter 12</a>). The app tells you at import if DVW times run past the end of the video.</li>
  <li><b>Videos in a format that cannot be played as they are</b> are converted at import. Long videos take a while.</li>
  <li>While signed out, the library holds one match.</li>
</ul>

<h2 id="list">The library list</h2>
''' + shot('library', 'A library with four matches. The project made from them is on the right.') + '''
<ul class="dots">
  <li>Type team codes or dates in the box at the top to narrow the list (for example <code>RSH 2026-10</code>).</li>
  <li>The open button on a match makes a project of that one match with the chosen team as the target, for a quick look.</li>
  <li>The list is split into tabs by <b>season</b> (<a href="#season">described below</a>).</li>
  <li><span class="ui">Delete</span>, in the "…" menu of a match, asks for <span class="ui">Library only</span> or <span class="ui">Files to the trash too</span>. Library only keeps the video and scout files. Files to the trash too also moves the match's video (and, for a rallies-only video, the .segments.json beside it) to the trash, where it can be restored. The scout file is kept: it is small, and the original is sometimes wanted later. When the full video of a match with a rallies-only version is deleted, projects that use the match switch to the rallies-only version the next time they open, and their scene clips and serve marks move to it. Files another match also uses are kept.</li>
</ul>
<h3 id="season">Seasons</h3>
<p>An imported match goes by itself into the season of its date (from July, for example <code>2026/27</code>). If there is no such season yet, the app makes it. A match without a date goes under <span class="ui">Not set</span>.</p>
<ul class="dots">
  <li>To move a match, choose <span class="ui">Change season…</span> in its "…" menu.</li>
  <li>When the list is narrowed, and in the <span class="ui">Not set</span> tab, <span class="ui">Set the season of the matches shown</span> moves all the matches shown at once.</li>
  <li>To keep a league and a cup of the same year apart, press <span class="ui">Duplicate</span> under <span class="ui">Settings</span> → <span class="ui">Season</span> to make a second season, then move the matches.</li>
</ul>
<p><a href="08-data.html#season">Chapter 8</a> lists what each season can have of its own.</p>
'''

    B['03-project.html'] = '''
<h1>3. Making a project</h1>
<p class="m-lead">Choose one team to analyse and gather its matches. Make one project per team, whether you are reviewing your own side or scouting an opponent.</p>

<h2 id="new">A new project</h2>
<ol class="m-steps">
  <li>On the home screen, press <span class="ui">New project</span>.</li>
  <li>Enter a name (for example <code>Riverside Herons 2026</code>).</li>
  <li>Choose the <b>Target team</b> from the teams in your library. The matches it played become the candidates.</li>
  <li>Tick the matches to use. <span class="ui">Choose all candidates</span> ticks them all.</li>
  <li>Press <span class="ui">Create</span>. The project is made in the library's projects folder; use <span class="ui">Choose a place and create…</span> to put it elsewhere.</li>
</ol>
''' + shot('new-project', 'RSH chosen as the target team, with the matches ticked.') + '''
<div class="m-note">
  <strong>The target team is "our team" in the project</strong>
  <p>Home or away, the target team counts as our team: it is on the left of the scoreboard and the team filter treats it as ours. To scout an opponent, make a project with the opponent as the target team.</p>
</div>
<p>The project starts with the season most of its matches are in. Change it under <span class="ui">Settings</span> → <span class="ui">Season</span>.</p>
<p>To add or remove matches later, press the matches button at the top of the screen.</p>

<h2 id="court">Checking the court grid</h2>
<p>When you first open a match, the app finds the court lines in the video and fits a grid. Zones, flight paths and heatmaps are drawn on the court with it.</p>
''' + site_shot('court-autofit.jpg', 'Just after the automatic fit. Check that the four corner handles sit on the court corners, then press Done.') + '''
<ol class="m-steps">
  <li>See that the four handles are where the end lines meet the side lines. Drag any that are off.</li>
  <li>Check <b>Near team (set 1)</b>: the team on the camera side. The app works out later sets and the change of ends at 8 points in set 5.</li>
  <li>Press <span class="ui">Done</span>. The grid is saved with the match and used by other projects too.</li>
</ol>
<p>If it was not found, or to fix it later, open <span class="ui">Court setup</span> at the bottom of the <span class="ui">Shows</span> tab below the video.</p>

<h2 id="screen">The editing screen</h2>
''' + shot('scene', 'An open project: play list on the left, video in the middle, scene on the right.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Where</th><th>What</th></tr></thead>
  <tbody>
    <tr><td>Left</td><td>Filters and the play list (<a href="04-find.html">chapter 4</a>).</td></tr>
    <tr><td>Middle</td><td>The video and four tabs below it: <b>Clips</b> for the clip's range and slow motion, <b>Objects</b> for what you draw, <b>Shows</b> for the scoreboard and court overlays, <b>Fix data</b> for the selected play's time and points, the match's time offset and a check of the entries.</td></tr>
    <tr><td>Right</td><td>Three tabs: the scene, the video and Export (<a href="05-scene.html">chapter 5</a>).</td></tr>
    <tr><td>Top</td><td>Home, matches, Make (presets, data slides, reports and more), match report, analysis, shortcuts and settings.</td></tr>
  </tbody>
</table></div>
<p>Press <kbd>?</kbd> or <span class="ui">Shortcuts</span> for the list of keys.</p>
<p>▶ below the video (<kbd>Space</kbd>) plays and pauses the picture on screen. On the right, <span class="ui">Play scene</span> plays the open scene and <span class="ui">Play video</span> the whole video, from the start. <span class="ui">Stop</span> ends it.</p>
<h3 id="settings">Settings</h3>
<p><span class="ui">Settings</span> at the top has five groups: <b>Teams and data</b>, <b>Look</b>, <b>Court and plays</b>, <b>Playback and clips</b> and <b>App</b>. Type a word in <span class="ui">Search settings</span> to find a page. Each page says where it is kept, and whether it is saved at once or with <span class="ui">Save</span>. You are asked before unsaved changes are dropped.</p>
'''

    B['04-find.html'] = '''
<h1>4. Finding plays</h1>
<p class="m-lead">Narrow the play list on the left to what you want to show. Press a play to watch it.</p>

<h2 id="list">The play list</h2>
<p>Each row is one play of the DVW: set, score, team, number and name, ball direction (↑↓), skill and evaluation, and the attack combination or zones.</p>
<ul class="dots">
  <li>Press a row to play from just before it (the range repeats).</li>
  <li><kbd>↑</kbd> <kbd>↓</kbd> moves between plays, <kbd>Space</kbd> plays and pauses, <kbd>←</kbd> <kbd>→</kbd> steps back and forward, <kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> moves one frame.</li>
  <li><b>1–6</b> at the right end puts the play into the scene (<a href="05-scene.html">chapter 5</a>).</li>
  <li>A dot beside the set number means the play is in a scene of the project. Rest the mouse on the row to see which scenes and videos.</li>
</ul>

<h2 id="filter">Filters</h2>
''' + shot('filter', 'The filters narrowing the list by team, skill and evaluation.', narrow=True) + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Filter</th><th>How to use it</th></tr></thead>
  <tbody>
    <tr><td>Matches</td><td>The box at the top picks all matches or one. <span class="ui">Oldest first</span> and <span class="ui">Newest first</span> change the order.</td></tr>
    <tr><td>Team</td><td>All, our team (the target team) or the opponent.</td></tr>
    <tr><td>Cut</td><td>The clip's length. <b>Around the play</b> runs from some seconds before to some after the play; <b>To the rally's end</b> runs to the end of the rally. <b>Play through</b> plays rally by rally from the serve.</td></tr>
    <tr><td>Direction</td><td>Whether the ball goes up or down the screen. Needs a fitted court.</td></tr>
    <tr><td>Player</td><td>One player or several.</td></tr>
    <tr><td>Skill</td><td>Serve, Reception, Attack, Block, Dig, Set. Choose as many as you like.</td></tr>
    <tr><td>Evaluation</td><td># + ! - / =. With a skill chosen, its meaning for that skill is shown.</td></tr>
    <tr><td>Match situation</td><td>Set, score, rotation, opponent's rotation, players on court, phase (off reception or transition) and the reception's evaluation. <b>Score</b> (0–9, 10–19, 20–) goes by the points of the team in the lead before the rally. <b>On court</b> keeps the plays while the chosen player is on court (anywhere, front row or back row). Several players in one row means any one of them; each row added with <span class="ui">+ Add condition</span> must also hold (for example, A in the front row and B in the back row).</td></tr>
    <tr><td>Plays around</td><td>The skill, evaluation and team of the play just before or after in the rally. Your own set is skipped over (for example, attacks off reception). To find the sets themselves, choose Set under Skill.</td></tr>
    <tr><td>Details</td><td>Tempo, combination (attack combinations and setter calls), hit type and zones.</td></tr>
    <tr><td>Detailed query</td><td>Type numbers and codes as short text (<a href="#query">described below</a>).</td></tr>
  </tbody>
</table></div>
<p>A filter with nothing chosen means all. Below, you see how many plays match out of the total.</p>
<ul class="dots">
  <li><span class="ui">Clear filters</span> removes them all.</li>
  <li><span class="ui">+ Save conditions</span> keeps a set of filters under a name; press it to return to them.</li>
  <li><span class="ui">Add results to a marker…</span> puts all the matching plays into the marker you choose.</li>
</ul>

<h2 id="query">Detailed query</h2>
<p>Open <span class="ui">Detailed query (possession, rally, play)</span> below the filters to type conditions as short text. Suggestions appear as you type: pick one with <kbd>↑</kbd> <kbd>↓</kbd> and press <kbd>Enter</kbd>. Each condition becomes a chip; press it to remove it. Text that can mean two things offers both, so check the words on the chip. Capitals and small letters are the same.</p>

<h3 id="query-who">Team and number</h3>
<p><kbd>*</kbd> is the target team and <kbd>a</kbd> the opponent, whether each was home or away in the match. (Where the target team is not known, the DVW's own * is home and a is away.) A number is read as a player when a searched match has a player with it.</p>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Type</th><th>Meaning</th></tr></thead>
  <tbody>
    <tr><td><kbd>*17</kbd></td><td>All plays of the target team's number 17</td></tr>
    <tr><td><kbd>a17PV</kbd></td><td>The opponent's number 17, combination PV</td></tr>
    <tr><td><kbd>a17PV#</kbd></td><td>Of those, the ones evaluated #</td></tr>
    <tr><td><kbd>*5R=</kbd></td><td>Reception errors of the target team's number 5</td></tr>
    <tr><td><kbd>aKB</kbd></td><td>The opponent's sets with setter call KB</td></tr>
    <tr><td><kbd>aS</kbd></td><td>The opponent's serves</td></tr>
  </tbody>
</table></div>
<p>With several opponents, <kbd>a17</kbd> matches number 17 of any of them.</p>

<h3 id="query-play">Skill, evaluation, combination, zones</h3>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Type</th><th>Meaning</th></tr></thead>
  <tbody>
    <tr><td><kbd>S</kbd> <kbd>R</kbd> <kbd>E</kbd> <kbd>A</kbd> <kbd>D</kbd> <kbd>B</kbd> <kbd>F</kbd></td><td>Serve, reception, set, attack, dig, block, freeball</td></tr>
    <tr><td><kbd>R#</kbd></td><td>An evaluation (# + ! - / =)</td></tr>
    <tr><td><kbd>PV#+</kbd> <kbd>aS=/</kbd></td><td>Several evaluations at once; any of them matches</td></tr>
    <tr><td><kbd>AH</kbd> <kbd>*80AH#</kbd></td><td>The letter right after the skill is the ball type (H M Q T U N O, the same as the Tempo filter). AH is a high ball attack</td></tr>
    <tr><td><kbd>X5</kbd> <kbd>KB</kbd></td><td>Attack combination, setter call</td></tr>
    <tr><td><kbd>KBF</kbd></td><td>Setter call and target attacker: F is zone 4, B zone 2/1, C zone 3, P pipe, S setter</td></tr>
    <tr><td><kbd>A40</kbd> <kbd>A4</kbd></td><td>Zones. Two digits are start and end, 0 meaning any (A40: attacks from zone 4). One digit is the end (A4: to zone 4)</td></tr>
  </tbody>
</table></div>

<h3 id="query-comma">After a comma: rotation and reception</h3>
<p>A comma (or a semicolon, <kbd>;</kbd>) adds a rotation or a reception condition. A rotation is <kbd>Z1</kbd> to <kbd>Z6</kbd> (the zone the setter is in). Several digits are any of those rotations (<kbd>Z165</kbd> is Z1, Z6 or Z5).</p>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Type</th><th>Meaning</th></tr></thead>
  <tbody>
    <tr><td><kbd>a17PV,Z1</kbd></td><td>The opponent's number 17, PV, with the hitting team (here the opponent) in Z1</td></tr>
    <tr><td><kbd>a17PV,*Z1</kbd></td><td>The same, with the target team in Z1</td></tr>
    <tr><td><kbd>aZ1</kbd></td><td>Plays of both teams while the opponent is in Z1</td></tr>
    <tr><td><kbd>*KA;aZ165</kbd></td><td>The target team's setter call KA while the opponent is in Z1, Z6 or Z5</td></tr>
    <tr><td><kbd>*Z12345</kbd></td><td>Plays while the target team is in any rotation but Z6</td></tr>
    <tr><td><kbd>*80A,R#+</kbd></td><td>Attacks by the target team's number 80 off a # or + reception</td></tr>
    <tr><td><kbd>aKBF,R-,*Z4</kbd></td><td>Combined: the opponent's KBF off a - reception, with the target team in Z4</td></tr>
  </tbody>
</table></div>
<p>A reception condition covers only the attack that follows that reception, not transition. <kbd>R#+</kbd> on its own searches for the receptions themselves.</p>

<h3 id="query-rows">Combining with the plays around</h3>
<p>Several chips in one row must all be true of one play. The three choices under a row change how it searches.</p>
<ul class="dots">
  <li><b>Matches / Does not match</b>: whether the condition is there or not.</li>
  <li><b>Same / Previous / Next</b>: where to look.</li>
  <li><b>Play / Possession / Rally</b>: the unit. A possession is one team's plays until the ball goes to the other side. With Rally you can also choose same team, opponent or either (not shown when a chip names a team).</li>
</ul>
<p>Typing a number in the first row sets the unit to Play, so you see that player's plays only. Change it to Possession or Rally to see what happened around them. <span class="ui">+ Add condition</span> adds a row; plays must satisfy every row.</p>

<h2 id="code">Correcting codes</h2>
<p>Scouting mistakes, such as a wrong evaluation or player, can be fixed in the app. The quickest way is to select the play and press <kbd>Enter</kbd>: its code opens on one line; edit it and press <kbd>Enter</kbd> to save and open the next play. <kbd>↑</kbd> <kbd>↓</kbd> moves between plays (saving changes) and <kbd>Esc</kbd> closes. To pick each part from lists, or to delete or add plays, <b>right-click</b> the row, open <span class="ui">Correct the code</span>, choose player, skill, type, evaluation, combination and zones, or edit the code, and press <span class="ui">Save</span>.</p>
<ul class="dots">
  <li>Corrected plays are marked in the list: ✎ code, ⌖ points, ＋ added. Filters, reports, data slides and court overlays all use the corrected codes.</li>
  <li>For a match with corrections, <span class="ui">Corrected plays only</span> and <span class="ui">Show deleted plays</span> appear above the list.</li>
  <li>Corrections are kept in the library; the scout file itself is not changed. <span class="ui">Back to the file code</span> undoes them at any time.</li>
  <li>If you later replace the scout file and that line's code has changed, the correction is not used.</li>
</ul>
<h3>Correcting where the ball was hit and landed</h3>
<p>You can also fix a play's start and end points. The corrected points are used by the court overlays.</p>
<ul class="dots">
  <li><b>On the video</b>: select the play, press <span class="ui">Correct the points on the court</span> in the <span class="ui">Fix data</span> tab and drag on the court from the start point to the end point. The current points show in green (start) and red (end); drag one, or drag a new line. Press <kbd>Esc</kbd> to finish. Needs a fitted court.</li>
  <li><b>On a court diagram</b>: drag in the same way in the <span class="ui">Correct the code</span> window, or via <span class="ui">Correct on a court diagram…</span>. The play's team is at the bottom.</li>
</ul>
<p>For serves and attacks, if a point's zone differs from the code's, press <span class="ui">Match the zones too</span> to set the code's zones to the points.</p>
<p><span class="ui">Clear the points</span> removes them and <span class="ui">Back to the file’s points</span> restores them. Reception and dig lines are drawn from the opponent's serve or attack points.</p>
<h3>Deleting and adding plays</h3>
<p><span class="ui">Delete this play</span> removes a play entered by mistake, without asking; undo from the notice at the top or with <kbd>Ctrl</kbd> + <kbd>Z</kbd>. Later, turn on <span class="ui">Show deleted plays</span> and right-click the faded row. A clip of a deleted play no longer plays.</p>
<p><span class="ui">Add a play after this…</span> inserts a play that was missed. Its time starts at the video position or one second after the play above; <span class="ui">Playhead</span> takes the current position and <span class="ui">−1f</span> <span class="ui">+1f</span> step by frames.</p>
<h3>Writing out the corrected scout file</h3>
<p><span class="ui">This match’s corrections and export…</span> lists the match's corrections, which you can undo one by one or all at once.</p>
<ul class="dots">
  <li><span class="ui">Write out as DVW…</span> writes a new .dvw with the corrections, separate from the original. DataVolley can open it.</li>
  <li><span class="ui">Write out as VSM…</span> is for matches imported from a VolleyStation .vsm.</li>
</ul>
<p>The original scout file is never overwritten.</p>

<h2 id="check">Checking the entries</h2>
<p><b>Check the entries</b>, at the bottom of the <span class="ui">Fix data</span> tab, looks through the match's scout for plays that may have been entered wrongly. It does not look at the video: it lists what does not fit the rules of volleyball or the plays before and after.</p>
<ul class="dots">
  <li>A serve by a player out of the serving order</li>
  <li>A fourth touch by the same team, or two touches in a row by the same player</li>
  <li>A back-row player who blocks, or attacks from the front</li>
  <li>A rally whose last play does not match the team that scored, or does not end it</li>
  <li>A time earlier than the play before</li>
</ul>
<ol class="m-steps">
  <li>Select a play, open the <span class="ui">Fix data</span> tab and press <span class="ui">Open the list</span>.</li>
  <li>Press a row to see the play on the video.</li>
  <li>If it is wrong, press <span class="ui">Fix…</span> to correct the code. For a time, move the red line under "This play" above.</li>
  <li>If it is right, <span class="ui">Fine</span> takes it off the list. You can bring it back later.</li>
</ol>
<p>The list is worked out again after every correction. Correct plays can be listed too, such as a rally ended by the referee's decision. For a match where every play was entered on the home side, only the times are checked.</p>
'''

    B['05-scene.html'] = '''
<h1>5. Scenes and videos</h1>
<p class="m-lead">Put plays into a scene, group them by marker, arrange scenes into a video and export an MP4.</p>

<h2 id="scene">Putting plays into a scene</h2>
<ol class="m-steps">
  <li>The first time, press <span class="ui">Create a video</span> and <span class="ui">Create a scene</span> on the right.</li>
  <li>Press <b>1–6</b> at the right end of a play to add it to the current scene under that marker. Selecting a row and pressing <kbd>1</kbd>–<kbd>6</kbd> does the same.</li>
  <li>The scene on the right lists clips by marker.</li>
</ol>
''' + shot('scene', 'Attacks added to the scene under two markers. The scoreboard, player name and attack path appear on the video.') + '''
<ul class="dots">
  <li>Press the same number again to remove the marker; <kbd>0</kbd> removes all. A play can have several markers.</li>
  <li>Press a marker's name to rename it. The name appears on its title card.</li>
  <li>Drag the ⠿ handle to reorder clips and markers.</li>
  <li><b>Unmarked</b> clips are neither played nor exported.</li>
  <li><kbd>D</kbd> <kbd>F</kbd> moves to the previous or next clip of the scene.</li>
</ul>

<h2 id="clip">Changing a clip's length</h2>
<p>Select a clip and its range appears in the <span class="ui">Clips</span> tab. Drag the ends of the bar, or type IN and OUT seconds, which are relative to the time of the play. <kbd>[</kbd> <kbd>]</kbd> set IN and OUT to the current position. <span class="ui">+ Slow</span> and <span class="ui">+ Hold</span> slow down or freeze part of the clip.</p>

<h2 id="video">Arranging scenes into a video</h2>
<ol class="m-steps">
  <li>Open the <span class="ui">Video</span> tab on the right.</li>
  <li>Make another scene with <span class="ui">+ New scene</span>, or add one with <span class="ui">Add an existing scene</span>.</li>
  <li>Drag scenes into order. <span class="ui">Card</span> turns the title card before a scene on or off.</li>
</ol>
<p>A scene can be in any number of videos. Editing it changes all of them.</p>

<h2 id="export">Exporting an MP4</h2>
''' + shot('export', 'The Export tab: everything, one scene or one marker.', narrow=True) + '''
<ol class="m-steps">
  <li>Open the <span class="ui">Export</span> tab.</li>
  <li>Choose what to export: <span class="ui">Export all</span>, one scene or one marker.</li>
  <li>Press <span class="ui">Export to MP4</span> and choose where to save.</li>
</ol>
<ul class="dots">
  <li>What you see on the video (court grid, zones, charts, set distribution and so on) is in the export too.</li>
  <li>Change fades, title cards and the look of the scoreboard and captions in <span class="ui">Video settings</span> (<a href="10-export.html">chapter 10</a>).</li>
  <li><span class="ui">Also export YouTube chapters</span> writes a text file of chapters beside the MP4.</li>
  <li>Exporting needs you to be signed in (trial or subscription).</li>
</ul>
<div class="m-note">
  <p>That is your first video. To add objects and text, see <a href="06-draw.html">chapter 6</a>; for data on the court, <a href="07-court.html">chapter 7</a>.</p>
</div>
'''

    B['06-draw.html'] = '''
<h1>6. Drawing on the video</h1>
<p class="m-lead">Draw headlines, arrows, circles, text and pictures on a clip, set when they show, and add slow motion or holds to make your point.</p>
''' + site_shot('finish-annotate.jpg', 'An attack with a headline, a circle around the double block, an arrow to open court and a note.') + '''
<h2 id="tools">Drawing tools</h2>
<p>Select a clip of a scene, open the <span class="ui">Objects</span> tab, choose a tool and drag on the video.</p>
''' + shot('objects', 'The Objects tab: tools above, the style of the next object below.', narrow=True) + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Tool</th><th>Key</th><th>How to use it</th></tr></thead>
  <tbody>
    <tr><td>Select</td><td><kbd>V</kbd></td><td>Select and move objects; resize with the handles. <kbd>Shift</kbd> + click selects several.</td></tr>
    <tr><td>Text</td><td><kbd>T</kbd></td><td>Click and type. <kbd>Alt</kbd> + <kbd>Enter</kbd> starts a new line.</td></tr>
    <tr><td>Arrow, curved arrow</td><td><kbd>A</kbd></td><td>Drag from start to end. Hold <kbd>Shift</kbd> for straight vertical or horizontal. Bend a curved arrow with the blue point.</td></tr>
    <tr><td>Circle, rectangle, triangle</td><td><kbd>C</kbd> <kbd>R</kbd> <kbd>G</kbd></td><td>Drag to draw. A triangle can show the courses open from a hitting point.</td></tr>
    <tr><td>Polyline, polygon</td><td><kbd>L</kbd> <kbd>P</kbd></td><td>Click to place points; double-click or <kbd>Enter</kbd> to finish. <kbd>Shift</kbd> keeps the line straight; <kbd>Backspace</kbd> removes the last point.</td></tr>
    <tr><td>Freehand</td><td></td><td>Draws the line you drag.</td></tr>
    <tr><td>Numbered circles</td><td></td><td>Each click places the next number.</td></tr>
    <tr><td>Rectangle and cylinder on the court</td><td></td><td>Placed on the floor in the court's perspective. Needs a fitted court.</td></tr>
    <tr><td>Image / PDF</td><td></td><td>Puts a picture, or the first page of a PDF, on the video.</td></tr>
    <tr><td>Paint zones</td><td></td><td>Pick zones (9 or 81 cells) on a small court and paint them on the video.</td></tr>
  </tbody>
</table></div>
<p>Set the style (line colour, width and type, arrowheads, fill, text colour and size, bold, outline, box) before drawing, or select an object and change it. <kbd>Ctrl</kbd> + <kbd>C</kbd> / <kbd>V</kbd> copies objects and <kbd>Ctrl</kbd> + <kbd>Z</kbd> undoes.</p>

<h2 id="arrange">Aligning objects</h2>
<p>With objects selected, <b>Arrange</b> appears in the style area, on title cards and slides too. Grouped objects move as one.</p>
<ul class="dots">
  <li><b>Align</b>: select several and press left, center, right, top, middle or bottom. A single object aligns to the picture.</li>
  <li><b>Distribute</b>: with three or more, space them evenly across or down; the two at the ends stay.</li>
  <li><b>Center on the picture</b>: moves the selection to the middle, keeping its layout.</li>
  <li><b>Smart guides</b>: dragged objects snap to the edges and centres of others and of the picture, with a pink line. Hold <kbd>Alt</kbd> to move freely.</li>
</ul>

<h2 id="headline">Headline</h2>
<p>Text typed in the <b>Headline</b> box appears large at the top centre of the video, for the one thing the clip should say.</p>

<h2 id="time">Timing and motion</h2>
<ul class="dots">
  <li>The <b>Show time</b> bar shows when the selected object appears and disappears; drag its ends.</li>
  <li><b>Fade in</b> sets how long it takes to fade; <b>Draw-on animation</b> draws lines and circles progressively.</li>
  <li><b>Emphasis</b> (pulse, blink, ripple) keeps drawing the eye while it shows.</li>
  <li><b>Shows on</b> chooses this clip only, or every clip of the marker, scene or video.</li>
</ul>

<h2 id="slow">Slow motion and holds</h2>
<p>In the <span class="ui">Clips</span> tab, press <span class="ui">+ Slow</span> or <span class="ui">+ Hold</span> at the moment you want. Slow plays one second at half speed; a hold freezes the picture for two seconds. Change the range, speed and length below. Show objects during a hold to give yourself time to explain.</p>

<h2 id="cards">Title cards</h2>
''' + site_shot('finish-card.jpg', 'A title card at the start of a marker.') + '''
<p>Title cards with a name can open the video, each scene and each marker; the <span class="ui">Card</span> switches turn them on and off. Open a card with ⚙ to edit its text, the title's place and size, and objects (team logos go in as objects). The same layout can be copied to the other kinds of card.</p>

<h2 id="slides">Adding slides</h2>
<p>Put explanation slides between clips by right-clicking a clip in the scene or a marker heading.</p>
<ul class="dots">
  <li><span class="ui">+ Screen to slide</span> (Clips tab): a slide with the current frame as its background, to draw on.</li>
  <li><span class="ui">Blank slide</span>: a plain slide in the title card colour.</li>
  <li><span class="ui">Load PDF / images</span>: one slide per page, for example from a PowerPoint saved as PDF. A revised PDF can be loaded again.</li>
</ul>

<h2 id="palette">Palette</h2>
<p>Select a combination of objects you use often and press <span class="ui">Save selection</span> to keep it in the palette at the bottom right, available in other projects too.</p>
<p>✎ at the right of the playback bar is the <b>edit mode</b>: it puts the side columns away and shows the video and its editing larger. There, the palette opens from the button beside ✎. Press ✎ again to go back.</p>
'''

    B['07-court.html'] = '''
<h1>7. Court overlays</h1>
<p class="m-lead">The positions in the scout file can be drawn on the court in the video. The scoreboard and player names are turned on and off in the same place: the <span class="ui">Shows</span> tab below the video.</p>
''' + shot('view-tab', 'This play in the Shows tab. Pictures with a ✓ are on the video now.', narrow=True) + '''
<h2 id="use">Showing and removing</h2>
<p>Everything you can show is a small picture, in three groups: <span class="ui">Match info</span>, <span class="ui">This play</span> and <span class="ui">This player's tendencies</span>. The number beside a group is how many of its items are on the video.</p>
<ol class="m-steps">
  <li>Click a picture to show it on the video. It gets a ✓.</li>
  <li>Its settings appear on the right. The ones you rarely need are folded under <span class="ui">More settings</span>.</li>
  <li>To take it off, click the ✓ on the picture or <span class="ui">Remove</span> on the right.</li>
</ol>
<p>While the Shows tab is open, you can also select something by clicking it on the video.</p>

<h3 id="scope">Changing just one clip</h3>
<p>A change normally applies to every clip of the video. To change one clip, make the change, then choose <span class="ui">This clip only</span> under "The change applies to" on the right. For a clip in a marker, open <span class="ui">Another range</span> to choose <span class="ui">Every clip of this marker</span>.</p>
<p>You can choose the range for the landing ripple, the detail of From and to, and the player's tendencies (except Evaluation by touch and Figures by zone). The scoreboard and player caption can be hidden on one clip. Everything else is the same on every clip.</p>
<p><span class="ui">Drop this clip's own look</span> returns a clip's own court settings to the video's.</p>

<h2 id="prepare">Court setup</h2>
<p>This play and This player's tendencies need a match with a fitted court grid. Fit it under <span class="ui">Court setup</span>, folded at the bottom of the Shows tab. Once fitted for a match, you rarely need it.</p>
<p>Fit the grid's corners and <b>Near team (set 1)</b> here (<a href="03-project.html#court">chapter 3</a>).</p>

<h2 id="auto">Match info</h2>
<p>The scoreboard, captions and other items laid over the picture. They work without a fitted court too.</p>
<ul class="dots">
  <li><b>Scoreboard</b>: points and sets before the rally. Our team is on the left.</li>
  <li><b>Player caption</b>: the player's number, name, skill and evaluation. The name can be rewritten for all videos, this video or this clip.</li>
  <li><b>Player's figures</b>: numbers such as the player's kill and error rates.</li>
  <li><b>Serve speed</b>: mark the serve hit and the receiver's touch in the <span class="ui">Fix data</span> tab to show the average speed.</li>
  <li><b>Score progress</b>: which team won each of the last 10 points.</li>
  <li><b>Rotation</b>: the six players of each team on a small court, the near team below.</li>
  <li><b>Win prob.</b>: the target team's chance of winning the set, as a number and a line that move with every touch. Set its position to <span class="ui">Bottom of the picture, full width (monitor)</span> to show the whole set's line across the bottom of the picture instead, with a vertical line at the current moment. With the monitor, tick <span class="ui">Show the change near the play</span> under <span class="ui">More settings</span> to show each change above the player who touched the ball (in a match with a court grid). <a href="08-data.html#winprob">Chapter 8</a> explains the numbers.</li>
  <li><b>Clip number</b>: the clip's place in its marker, such as 2 / 5.</li>
  <li><b>Marker name</b>: the name you gave the marker, shown for the whole clip.</li>
</ul>
<p>Select a picture to change its position and size on the right. Design and colours are changed in <span class="ui">Video settings</span> (<a href="10-export.html">chapter 10</a>).</p>

<h2 id="one">This play</h2>
<p>What is drawn on the court for the play selected in the list or the scene. Only what fits that play is listed.</p>
<ul class="dots">
  <li><b>From and to</b>: the start zone in green and end zone in red, joined by an arrow. <b>Detail</b> switches to sub-zones or the scout's clicked points. Under <span class="ui">More settings</span>, choose whether to show an icon for the result after landing (star for ace or kill, cross for error, shield for blocked) and whether to colour the path by result.</li>
  <li><b>Landing ripple</b>: an effect such as a spreading ring where a serve or attack lands. If it does not match the ball in the video, adjust the seconds under <span class="ui">More settings</span>.</li>
  <li><b>Zoom in on the player</b>: zooms in only around the player's touch. The scoreboard and caption keep their size.</li>
  <li><b>Set path</b>: with a set or attack selected, the real ball of the set, repeated along its path. It takes a few seconds to appear and does not work when the camera moves.</li>
  <li><b>Set position</b>: with an attack selected, an S where the set before it was made.</li>
  <li><b>Evaluation mark</b>: with a reception or dig selected, its evaluation symbol (# + ! − / =) in colour over where it was touched, for about 3 seconds from the touch.</li>
  <li><b>Grid</b>: lines dividing the court into zones. You can change its range (whole court, top half or bottom half), opacity, colour and line width.</li>
  <li><b>Reception evaluation areas</b>: colours on the floor for where a pass counts as # and where as +. Define them under <span class="ui">Reception areas</span> in the settings.</li>
</ul>
''' + site_shot('court-zone.jpg', 'An attack\'s start zone (green) and end zone (red) joined by an arrow.') + site_shot('court-flight.jpg', 'An attack\'s path from the hitting height to where it landed.') + '''
<h2 id="all">This player's tendencies</h2>
<p>The selected play's player, with their plays from all matches drawn together. Serve, attack, set, and reception and dig each keep their own settings. Once something is on, <b>Plays</b> appears below the pictures: choose all matches, only this match, scene, marker or rally, or only the search results.</p>
''' + shot('view-tendencies', 'This player\'s tendencies with the heatmap on. An attack is selected, so what fits an attack is listed.', narrow=True) + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Overlay</th><th>Selected play</th><th>What it shows</th></tr></thead>
  <tbody>
    <tr><td>Heatmap</td><td>Serve, attack</td><td>Where the ball lands most, in colour. Click it on the video to list the five nearest.</td></tr>
    <tr><td>Serve paths</td><td>Serve</td><td>All of the player's serves fly with the selected one.</td></tr>
    <tr><td>Landing points</td><td>Serve, attack</td><td>Each landing as a dot. Click a dot to go to that play.</td></tr>
    <tr><td>Share by direction</td><td>Attack</td><td>Five directions fanned out from the hitting point, with the share of each. Counts plays with the same attack code.</td></tr>
    <tr><td>Course chart</td><td>Serve, attack</td><td>The player's directions seen from above, coloured by result, in a corner.</td></tr>
    <tr><td>Set distribution chart</td><td>Attack, set</td><td>Who that setter set in this rotation, as a chart in a corner.</td></tr>
    <tr><td>Set distribution on court</td><td>Attack, set</td><td>The same distribution drawn on the court itself.</td></tr>
    <tr><td>Evaluation by touch</td><td>Reception, dig</td><td>The player's receptions (digs) from all matches as evaluation symbols where they were touched.</td></tr>
    <tr><td>Figures by zone</td><td>Reception, dig</td><td>Each zone's share of # and + and the count of each symbol, on the floor: greener for a higher share, redder for a lower one. Receptions are split by <b>Where played</b> (strong and weak areas) or <b>Where it came from</b> (shown on the other side). Digs always go by where they were played.</td></tr>
  </tbody>
</table></div>
<p>Evaluation by touch and Figures by zone can be filtered further beside Plays. Receptions by the kind of <b>serve</b> (jump, jump float, float); digs by <b>block touch</b> (left out as usual; or included, or touched only) and by the <b>attack hit</b> (hard hits, or soft hits and tips). A block touch is the team's own block recorded right before the dig.</p>
<p>To remove them all at once, click <span class="ui">Take off all of this player's tendencies</span>.</p>
''' + site_shot('court-serve.jpg', 'One player\'s serve paths with a heatmap of landings.') + site_shot('court-cones.jpg', 'Five directions from an attacker\'s hitting point, with their shares.') + '''
<h2 id="save">Saving and exporting</h2>
<p>What you see on the video goes into the export as it is.</p>
<p>Shows tab settings are saved with each video.</p>
'''

    B['08-data.html'] = '''
<h1>8. Data slides and reports</h1>
<p class="m-lead">Make numbers from the project's matches as well as video. Data slides can go into a video or be exported as PNG, PDF or PowerPoint.</p>

<h2 id="slides">Data slides</h2>
<p>Press <span class="ui">Make</span> → <span class="ui">Make a data slide</span> at the top, choose the kind, team and players, and press <span class="ui">Create</span>. The slide goes into the chosen marker or becomes a scene's title card.</p>
''' + shot('board', 'The data slide window, with a preview of the result.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Kind</th><th>What it shows</th></tr></thead>
  <tbody>
    <tr><td>Serve, attack</td><td>A direction chart per player, with break, error and kill rates.</td></tr>
    <tr><td>Set</td><td>Where the sets went, by reception quality and setter call; or side-out by rotation.</td></tr>
    <tr><td>Rotation</td><td>One slide per rotation: formation, main attackers' cones and the attack share.</td></tr>
    <tr><td>Team comparison</td><td>The teams of two projects side by side on side-out, break, attack, serve, reception and more.</td></tr>
    <tr><td>Player stats</td><td>Basic serve, attack and reception numbers per player.</td></tr>
  </tbody>
</table></div>
''' + site_shot('slide-rotation.jpg', 'A rotation slide.') + site_shot('slide-setter.jpg', 'A setter slide: distribution by reception quality and setter call.') + '''
<p>Photos come from player photo packs. Text and photos can be moved afterwards, and arrows and shapes added.</p>

<h2 id="preset">Making from a preset</h2>
''' + site_shot('preset.jpg', 'Make from a preset: a side-out video split by reception quality.', narrow=True) + '''
<p><span class="ui">Make</span> → <span class="ui">Make a video from a preset</span> builds a whole video of a fixed kind. Choose side-out, serve, block or attack and how to split it (by rotation, player, zone, result and so on). When you have more matches, <span class="ui">Remake</span> rebuilds it.</p>

<h2 id="rallycut">Making a rallies-only match video</h2>
<p><span class="ui">Make</span> → <span class="ui">Make a rallies-only match video</span> cuts out the time between sets, timeouts and rallies, and joins every rally into one video. A rally runs from the serve to the last play, with a margin before and after it (5 s before the serve and 7 s after the last play to start with). The picture is not re-encoded, and the source video and scout file are left as they are. The "…" menu on a full video's row in the home screen's library does the same (there you can choose <span class="ui">Import the new video into the library</span>).</p>
<p>It is saved in the library's folder as "match name_only_Rally.mp4" unless you choose otherwise. A scout file (.dvw or .vsm) with its times moved to the cut video is written beside it, with the codes and names you corrected here. With <span class="ui">Add the new video to this project as a match</span> ticked, it is imported as a match with offset 0, keeping the court grid and picture correction. In the library it shows <span class="ui">rallies only</span> under its length, and its full video shows <span class="ui">Rally cut made</span>. The library tells it by the <code>.segments.json</code> beside the video, so keep that file. Cuts fall on keyframes, so each rally may run a little longer than set.</p>
<p>Scenes made on the full video keep using it. When the project has the rallies-only version, choose the source match in the same window and <span class="ui">Move the clips to the rallies-only version</span> appears. It moves all of that match's clips onto the cut and changes their start and end, objects' show times, slow motion and set distribution span to its times. Clips whose play is not in the cut's scout stay on the full video, and they are listed with the clips whose range includes a part that was cut. Ctrl+Z (⌘Z on a Mac) undoes it.</p>

<h2 id="report">Match report</h2>
''' + site_shot('report-team.jpg', 'A team report over several matches.') + '''
<p><span class="ui">Match report</span> makes a one-page A4 report of one match or all together: points, serve, reception and attack per player and the team totals. <b>Press a number to list just those plays.</b> It can be saved as PDF.</p>

<h2 id="sheets">Reports</h2>
<p><span class="ui">Make</span> → <span class="ui">Reports</span> puts a team's serves, attacks or rotations on A4 portrait pages, with charts and numbers. Choose the kind, the team and the matches (any number) at the top. <span class="ui">Settings</span> there changes the charts and tables, and <span class="ui">Help</span> says how things are counted. It can be saved as PDF or Excel, and the window reopens with the last kind and view.</p>
<p>The serve sheet has each player's courses, BP%, errors, aces and kinds of serve, with room for handwritten notes. The share of serves to each zone is on the table sheet of the Excel file. <b>Court angle</b>, for serves and attacks, is 1–3 in perspective or flat (2D).</p>
<p>On the attack sheet, <span class="ui">OH and OP charts</span> splits the outside hitters' and opposites' charts by opposing blocker, by pass or by attack code. With <span class="ui">OH/OP: by attack code</span>, each player gets charts for the four codes they hit most. For each player you can remove, reorder or add codes, or put two or more in one chart. The PDF and Excel files match.</p>
<p>The rotation sheet has a page for each of P1–P6, on the rallies where the opponent serves. <span class="ui">Edit positions and arrows</span> lets you drag the players and run-ins. Under <span class="ui">Settings</span> you can also choose:</p>
<ul class="dots">
  <li><b>Chart</b>: flat from above, or 3D with the net and standing players.</li>
  <li><b>Flip top and bottom</b>: puts the target team at the bottom, for a team reading its own sheet.</li>
  <li><b>Court colour</b>: white, competition court, darker front zones, wood, or shaded by sets (darker where more sets go).</li>
</ul>
<p>There are two more kinds, both saved as PDF. <b>By player</b> is a sheet for the players you pick. <b>Custom</b> starts from a ready-made form or a blank page, and you arrange charts, tables and text as you like: in <span class="ui">Layout</span>, drag a part to another place or page.</p>
<h3 id="season">Settings for each season</h3>
<p>Under <span class="ui">Settings</span> → <span class="ui">Season</span> you can give attack codes your own names; codes with the same name count as one attack. The table is made when matches are imported (<a href="02-import.html#season">chapter 2</a>), and you can edit it or add codes from other DVW and VSM files. A season can also have its own colours, team logos, positions and players added or removed. What you do not change follows the library.</p>

<h2 id="analysis">Analysis</h2>
''' + site_shot('analysis-rotation.jpg', 'The rotation tab of the analysis.') + '''
<p><span class="ui">Analysis</span> shows the target team's numbers in tables: side-out and break, reception and attack, rotations, point runs, win probability, changes in set distribution and more.</p>
<p id="winprob"><span class="ui">Win probability</span> follows the target team's chance of winning the set, touch by touch. It is worked out from the scores and play results of the project's matches. Choose a match to see a chart for each set, with the plays that moved the chance most below. Press a point on the chart or a play in the table to list that play. It is not available for a match where every play was entered on the home side.</p>
<p>Press a number in a table to list the plays it counts. From there you can add them to a marker, or make a new video with <span class="ui">Make a video from these results</span>.</p>
'''

    B['09-compare.html'] = '''
<h1>9. Comparison videos</h1>
<p class="m-lead">Put two videos side by side or stacked, line them up at the same moment and compare. Good for technique, or the same situation in different matches. It works apart from projects, also with videos that have no DVW.</p>
''' + shot('compare', 'Two plays side by side, synced at the same moment.') + '''
<h2 id="new">Making a comparison</h2>
<ol class="m-steps">
  <li>On the home screen, open <span class="ui">Compare videos</span> and press <span class="ui">New comparison</span>.</li>
  <li>For each side, <span class="ui">Choose a video</span> from the library, or <span class="ui">Choose a file…</span> for a video without a DVW.</li>
  <li>For library matches, pick a play to jump to it.</li>
  <li>Bring both to the same moment (such as the serve contact) and press <span class="ui">Sync at this position</span>.</li>
</ol>
<p>Once synced, <span class="ui">Play both</span> (<kbd>Space</kbd>) moves them together; <span class="ui">−1f</span> <span class="ui">+1f</span> fine-tunes the offset.</p>

<h2 id="layout">Layout and zoom</h2>
<ul class="dots">
  <li><b>Side by side</b>, <b>Stacked</b> or <b>Overlay</b>; with overlay a slider sets how much the second shows through.</li>
  <li>Zoom with the mouse wheel and drag to move. <b>Link zoom</b> applies it to both.</li>
  <li><span class="ui">Match scale by court</span> lines up the two courts, when both are library matches with fitted courts.</li>
</ul>

<h2 id="save">Saving and exporting</h2>
<p>Comparisons save automatically and reopen from the <span class="ui">Compare videos</span> list. If saving fails, press <span class="ui">Retry</span> beside the message. <span class="ui">Export MP4</span> makes one MP4 of the seconds around the current position, as zoomed. It has no sound.</p>
'''

    B['10-export.html'] = '''
<h1>10. Export in detail</h1>
<p class="m-lead">Video settings for the look of the MP4, what can be exported, and exporting slides and reports. Exporting needs you to be signed in.</p>

<h2 id="settings">Video settings</h2>
<p>Open them with ⚙ beside the video's name, or <span class="ui">Video settings</span> in the Export tab. They belong to each video, with a preview.</p>
''' + shot('video-settings', 'Video settings: design, and the place and size of the overlays.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Item</th><th>What it sets</th></tr></thead>
  <tbody>
    <tr><td>Colors</td><td>Colours of scoreboard, captions and title cards, shared by the project's videos.</td></tr>
    <tr><td>Design</td><td>Slant, Box, Light or Float.</td></tr>
    <tr><td>Scoreboard</td><td>Shown or not, place, size and set count.</td></tr>
    <tr><td>Player caption</td><td>Place, size, and which of number, name, skill, evaluation, stats, type shares and photo. <b>Type shares</b> are how the player's attacks or serves divide by kind, over all the project's matches; for how attacks were hit, they are shares of the attacks of the same tempo as the play on screen. For the stats, you choose the matches counted.</td></tr>
    <tr><td>Serve speed, rotation, win probability</td><td>Place and size. Win probability can also be a monitor across the bottom of the picture, with or without the change near the play (<a href="07-court.html#auto">chapter 7</a>).</td></tr>
    <tr><td>Title cards</td><td>Whether they open the video, scenes and markers, and for how long.</td></tr>
    <tr><td>Fade</td><td>Whether clips and cards fade, and how long.</td></tr>
  </tbody>
</table></div>

<h2 id="range">What to export</h2>
<p>Choose in the <span class="ui">Export</span> tab (<a href="05-scene.html#export">chapter 5</a>).</p>
<ul class="dots">
  <li><span class="ui">Export all</span>: the whole video as one MP4.</li>
  <li><span class="ui">Export each scene</span>: one file per scene, named after it.</li>
  <li><b>One scene or one marker</b>.</li>
  <li><b>One clip</b>: right-click it and choose <span class="ui">Export this clip only…</span> (no title card).</li>
</ul>
<p>You are asked before a file is overwritten. If another program, such as a player, has that file open, the app says so before it starts: close it there and export again. If it is opened during the export, the video is saved under another name such as <code>video (2).mp4</code>. An export can be cancelled, and closing the app during one asks first.</p>

<h2 id="quality">Quality</h2>
<p>Export is normally 720p. A <b>Quality</b> choice of 720p or 1080p appears <b>only when every match video used is 1080p or better</b>. 1080p files are larger and take longer.</p>

<h2 id="youtube">YouTube chapters</h2>
<p><span class="ui">Also export YouTube chapters</span> writes a .txt of scene start times beside the MP4. Paste it into the YouTube description. YouTube shows chapters only when there are at least three, each 10 seconds or longer.</p>

<h2 id="slides">Exporting slides and cards</h2>
<p>Open a slide or title card, press <span class="ui">Export</span> and choose the format.</p>
<ul class="dots">
  <li><span class="ui">Save as PNG…</span>: the open slide as a picture.</li>
  <li><span class="ui">Save as PDF…</span>: the scene's cards and slides as one PDF.</li>
  <li><span class="ui">Save as PowerPoint</span>: chosen slides as one PowerPoint file, optionally with objects you can still move there.</li>
</ul>
<p>Save the match report as PDF from the report window (<a href="08-data.html#report">chapter 8</a>).</p>
'''

    B['player-views.html'] = '''
<h1>11. Player's view</h1>
<p class="m-lead">Make a short video of an attack or a dig as the player saw it. The camera flies from the match video to the player's eyes, shows the blockers' hands and the gaps between them, or the ball coming in, and returns to the match.</p>
''' + shot('views-marks', 'The hands and the ball marked on the video. At the bottom right is what the attacker saw.') + '''
<h2 id="open">Opening it</h2>
<p>Open a project and press <span class="ui">Player's view</span> at the top. There are two tabs.</p>
<ul class="dots">
  <li><b>Attacker's view</b>: how the block looked to the attacker. The video is about 13 seconds long.</li>
  <li><b>Digger's view</b>: how the ball came to the player who dug the attack. The video is about 15 seconds long.</li>
</ul>
<p>Choose the match at the top right, and the team or player above the list. <span class="ui">Return to editing</span> takes you back to the editing screen.</p>
<div class="m-note">
  <p>It works with matches whose court corners are set (<a href="03-project.html#court">chapter 3</a>). The camera's position is worked out from the corners, so if they are off, the hands and players will be off too.</p>
</div>

<h2 id="attack">Attacker's view</h2>
<ol class="m-steps">
  <li>Pick an attack that has a block from the list. If the scout has no blockers for the attack you pick, the app tells you.</li>
  <li>Go to the frame where the ball is hit. <kbd>←</kbd> <kbd>→</kbd> move one frame at a time. <span class="ui">To the scouted time</span> goes back to the time recorded in the scout file.</li>
  <li>Click the middle of each of the blockers' palms: 4 clicks for a double block, 6 for a triple. For a hidden hand, click roughly where it is.</li>
  <li>Check the marks. The yellow circle should be on the ball and the larger dashed circles on the blockers' heads; drag any that are off. For a blocker leaning to one side, putting the larger circle on the head makes the body lean the same way.</li>
</ol>
<p>The first hand you click settles the frame of the hit. If it is the wrong frame, press <span class="ui">Choose the frame again</span>. If you misplace a hand, press <span class="ui">Remove one</span> (<kbd>Backspace</kbd>).</p>
<p>The app guesses the blockers' numbers; correct them under <span class="ui">Blockers</span> if they are wrong. <span class="ui">Hitting hand</span> starts as right. Choose <span class="ui">Left</span> once for a left-hander, and this computer remembers it for that player.</p>

<h2 id="dig">Digger's view</h2>
<p>The list shows the attacks that were dug. You can narrow it down by digger.</p>
<ol class="m-steps">
  <li>As in Attacker's view, click the blockers' hands in the frame of the hit. The two tabs share the marks of an attack, so there is no need to do it again if they are already there.</li>
  <li>Press <span class="ui">Next: the dig</span>.</li>
  <li>Go to the frame where the ball touches the digger's arms and click the ball. Drag the mark to adjust it. Clicking in another frame moves the moment of the dig to that frame.</li>
</ol>
<p><span class="ui">Back to the hit</span> and <span class="ui">To the dig</span> switch between the two frames.</p>

<h2 id="players">Putting the other players right</h2>
<p>The app reads where the other players are from the video. Once the hands are marked, a small court appears under <span class="ui">Players' places</span>, where you can correct them. The bottom of the drawing is the camera's side.</p>
''' + shot('views-court', 'With the pointer on the court drawing, the video shows a ring at everyone\'s feet, so you can compare the two.') + '''
<ul class="dots">
  <li><b>Move</b>: drag a player's dot.</li>
  <li><b>Add</b>: for a player the app missed, press an empty spot on the court drawing.</li>
  <li><b>Remove</b>: drag an extra player off the court drawing and let go.</li>
  <li><b>Undo</b>: <span class="ui">Back to automatic</span> returns everyone to where the app read them.</li>
</ul>
<p>The attacker and the blockers are placed by the marks on the video, so they cannot be moved on the court drawing. The dot with the thick outline is the player whose view it is. In Digger's view, moving the digger moves the view too.</p>

<h2 id="save">Previewing and saving the video</h2>
<ul class="dots">
  <li><span class="ui">Preview</span> (<kbd>Space</kbd>) plays the result on the spot. It works without signing in. It may take a few seconds to start.</li>
  <li><span class="ui">Make the video</span> asks where to save and makes an MP4. There is no sound. When it is done, <span class="ui">Open folder</span> shows the file.</li>
</ul>
<p>Saving the video needs you to be signed in with a trial or a subscription (<a href="01-start.html#login">chapter 1</a>).</p>
<div class="m-note warn">
  <p><strong>Marks last until you close the app</strong>Your marks and the places you corrected stay when you go to another play or tab, but they are gone once the app is closed. Save the videos you want before closing it.</p>
</div>
<p>The hands and the ball are worked out from where you clicked. The bodies, the other players' postures and the ball's path are estimates. To check fine details of a movement, use the match video itself.</p>
'''

    B['11-help.html'] = '''
<h1>12. Troubleshooting</h1>
<p class="m-lead">Common problems and how to fix them. If yours remains, contact us.</p>

<h2 id="files">A video or DVW is missing</h2>
<p>Moving or renaming files, or unplugging an external drive, makes them go missing. Press <span class="ui">Locate…</span> beside the file and choose where it is now. No need to import again.</p>

<h2 id="timing">Clips show the wrong moment</h2>
<p>Clips are cut at the times in the DVW. If the whole match is off by the same amount, fix it in the app.</p>
<ol class="m-steps">
  <li>Select a serve in the list and open the <span class="ui">Fix data</span> tab.</li>
  <li>Bring the video to the moment the serve is hit (<kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> for single frames).</li>
  <li>Under <b>Timing</b>, press <span class="ui">Make this the play’s moment</span>. Every play of the match moves by the same amount.</li>
</ol>
<p>You can also nudge it by half seconds or <span class="ui">Reset the offset to 0</span>. If the offset changes partway through, re-sync the DVW in DataVolley or VolleyStation and load it with <span class="ui">Locate…</span>. For a single play, change that clip's IN and OUT.</p>

<h2 id="court">Court overlays are off</h2>
<p>The grid's corners are not on the court corners, or the near team is wrong. Open <span class="ui">Court setup</span> in the <span class="ui">Shows</span> tab and fix them (<a href="03-project.html#court">chapter 3</a>). If the camera moves during the match, some moments will not fit.</p>

<h2 id="play">A video does not play, or import is slow</h2>
<p>Videos in a format that cannot be played are converted at import, which can take minutes for long ones.</p>

<h2 id="export">Cannot export or import</h2>
<ul class="dots">
  <li><b>Not signed in</b>: export and a second match need sign-in (<a href="01-start.html#login">chapter 1</a>).</li>
  <li><b>Trial or subscription ended</b>: subscribe from <span class="ui">Check your plan</span>. Your projects still open.</li>
  <li><b>A renewal is unpaid</b>: press <span class="ui">Pay the unpaid invoice</span> and pay on Stripe's invoice page.</li>
  <li><b>Offline for a long time</b>: sign-in is valid for 30 days. Connect once and open the app.</li>
  <li><b>No confirmation code</b>: check spam, then <span class="ui">Send again</span>.</li>
</ul>

<h2 id="cancel">Cancelling</h2>
<p>The team admin or the person who pays can cancel from the app, or from the admin page of SyncScout Web.</p>
<ol class="m-steps">
  <li>Press your account (email address) at the top right of the home screen.</li>
  <li>Press <span class="ui">Manage plan / cancel</span>. Stripe's page opens in your browser.</li>
  <li>Choose to cancel there. You can also change the card and see invoices.</li>
</ol>
<ul class="dots">
  <li>After cancelling you can use the app until the paid period ends, and can undo the cancellation until then.</li>
  <li>Your projects and exported videos stay on your computer.</li>
  <li>The button appears only with a paid subscription or an unpaid renewal. A trial needs no cancelling; nothing is charged automatically.</li>
  <li>It opens for team admins and for the payer (signed in with the email used to pay or the team's contact address).</li>
  <li>If you joined with the viewing passcode, it asks for the admin passcode. If you do not know it, ask your team admin.</li>
  <li>The payer can also cancel on the Link site of Stripe, which handles payments.</li>
</ul>

<h2 id="update">Cannot update</h2>
<p>If an update fails on Windows, use <span class="ui">Open the download page</span> and install the new version from there. Security software may be blocking it. <span class="ui">Show the log</span> opens update.log; attach it when you contact us. If the Mac app cannot replace itself, move it to the Applications folder and open it from there, or install the new version from the product site.</p>

<h2 id="data">Where your data is</h2>
<ul class="dots">
  <li>Videos and DVW files stay where they were. The app never copies or moves them.</li>
  <li>The library folder holds the match list, court grids and projects. To move to another computer, move the whole folder and choose it with <span class="ui">Change library</span>; use <span class="ui">Locate…</span> if video and DVW paths change.</li>
  <li>Deleted scenes, videos and matches are moved to a "deleted" folder, not erased at once.</li>
</ul>

<h2 id="contact">Contact</h2>
<p>Email <a href="mailto:syncscout@courtend.net">syncscout@courtend.net</a> with the app version (top left of the window), Windows or Mac, what happened and a screenshot.</p>
'''
    return B
