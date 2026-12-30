import { contextBridge, ipcRenderer } from 'electron'
import type { Api, ExportEvent, ImportProgress, UpdateEvent } from '../shared/types'
import type { RallyCutEvent } from '../shared/rallyCut'
import type { BlockEvent } from '../internal/blockSpots'
import type { TempoEvent } from '../internal/setTempo'
import type { ReceptionEvent } from '../internal/receptionSpots'

const api: Api = {
  getProject: () => ipcRenderer.invoke('project:get'),
  getLibrary: () => ipcRenderer.invoke('library:get'),
  chooseLibrary: () => ipcRenderer.invoke('library:choose'),
  scanFolders: again => ipcRenderer.invoke('library:scan', again),
  importPairs: pairs => ipcRenderer.invoke('library:importPairs', pairs),
  recentProjects: () => ipcRenderer.invoke('project:recent'),
  createProject: init => ipcRenderer.invoke('project:create', init),
  openProject: path => ipcRenderer.invoke('project:open', path),
  openMatchProject: (matchId, code) => ipcRenderer.invoke('project:openMatch', matchId, code),
  closeProject: () => ipcRenderer.invoke('project:close'),
  renameProjectAt: (path, name) => ipcRenderer.invoke('project:renameAt', path, name),
  renameProject: name => ipcRenderer.invoke('project:rename', name),
  setProjectMatches: ids => ipcRenderer.invoke('project:setMatches', ids),
  importMatch: () => ipcRenderer.invoke('match:import'),
  matchUsers: id => ipcRenderer.invoke('match:users', id),
  deleteMatch: (id, withFiles) => ipcRenderer.invoke('match:delete', id, withFiles),
  matchFiles: id => ipcRenderer.invoke('match:files', id),
  restoreMatch: id => ipcRenderer.invoke('match:restore', id),
  deleteProject: path => ipcRenderer.invoke('project:delete', path),
  scoutTimes: ids => ipcRenderer.invoke('match:scoutTimes', ids),
  relocateMatch: (id, part, replace) => ipcRenderer.invoke('match:relocate', id, part, replace),
  parseMatch: id => ipcRenderer.invoke('match:parse', id),
  otherProjects: () => ipcRenderer.invoke('project:others'),
  projectDvws: path => ipcRenderer.invoke('project:dvws', path),
  setMatchCourt: (id, court) => ipcRenderer.invoke('match:setCourt', id, court),
  setCodeEdit: (id, line, from, patch) => ipcRenderer.invoke('match:setCodeEdit', id, line, from, patch),
  setCodeEdits: (id, list, marks) => ipcRenderer.invoke('match:setCodeEdits', id, list, marks),
  setInsert: (id, ins) => ipcRenderer.invoke('match:setInsert', id, ins),
  clearScoutEdits: id => ipcRenderer.invoke('match:clearScoutEdits', id),
  exportScout: (id, format) => ipcRenderer.invoke('match:exportScout', id, format),
  setMatchSkillShift: (id, shift) => ipcRenderer.invoke('match:setSkillShift', id, shift),
  setMatchOffset: (id, offsetSec) => ipcRenderer.invoke('match:setOffset', id, offsetSec),
  setMatchLook: (id, look) => ipcRenderer.invoke('match:setLook', id, look),
  setServeMark: (id, fingerprint, patch) => ipcRenderer.invoke('match:setServeMark', id, fingerprint, patch),
  saveSettings: s => ipcRenderer.invoke('project:saveSettings', s),
  codeTables: () => ipcRenderer.invoke('codes:list'),
  saveCodeTables: tables => ipcRenderer.invoke('codes:save', tables),
  useSeason: id => ipcRenderer.invoke('codes:use', id),
  copySeason: (from, to) => ipcRenderer.invoke('codes:copy', from, to),
  setMatchSeason: (ids, season) => ipcRenderer.invoke('match:setSeason', ids, season),
  defenceAverage: season => ipcRenderer.invoke('season:defence', season),
  winFactorsAverage: season => ipcRenderer.invoke('season:winFactors', season),
  pickCodeFiles: () => ipcRenderer.invoke('codes:pickFiles'),
  listReels: () => ipcRenderer.invoke('reel:list'),
  listVideos: () => ipcRenderer.invoke('video:list'),
  saveVideo: v => ipcRenderer.invoke('video:save', v),
  deleteVideo: id => ipcRenderer.invoke('video:delete', id),
  saveReel: r => ipcRenderer.invoke('reel:save', r),
  deleteReel: id => ipcRenderer.invoke('reel:delete', id),
  chooseExportPath: name => ipcRenderer.invoke('export:choosePath', name),
  chooseExportFolder: names => ipcRenderer.invoke('export:chooseFolder', names),
  startExport: job => ipcRenderer.invoke('export:start', job),
  cancelExport: () => ipcRenderer.invoke('export:cancel'),
  exportPreparing: on => ipcRenderer.send('export:preparing', on),
  onUpdateEvent: cb => {
    const h = (_e: unknown, ev: UpdateEvent) => cb(ev)
    ipcRenderer.on('update:event', h)
    return () => ipcRenderer.off('update:event', h)
  },
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  logError: (kind, text) => ipcRenderer.send('app:error', kind, text),
  showErrorLog: () => ipcRenderer.invoke('app:errorLog'),
  updateHelp: what => ipcRenderer.invoke('update:help', what),
  openManual: page => ipcRenderer.invoke('app:manual', page),
  appVersion: () => ipcRenderer.invoke('app:version'),
  usagePing: () => ipcRenderer.invoke('app:usagePing'),
  setUsagePing: on => ipcRenderer.invoke('app:setUsagePing', on),
  narrationOn: () => ipcRenderer.invoke('app:narration'),
  setNarrationOn: on => ipcRenderer.invoke('app:setNarration', on),
  originalSoundOn: () => ipcRenderer.invoke('app:originalSound'),
  setOriginalSoundOn: on => ipcRenderer.invoke('app:setOriginalSound', on),
  saveNarration: (clipId, data) => ipcRenderer.invoke('narration:save', clipId, data),
  readNarration: file => ipcRenderer.invoke('narration:read', file),
  account: () => ipcRenderer.invoke('account:get'),
  accountSendCode: email => ipcRenderer.invoke('account:sendCode', email),
  accountSignIn: (email, code) => ipcRenderer.invoke('account:signIn', email, code),
  accountRefresh: teamId => ipcRenderer.invoke('account:refresh', teamId),
  accountCheckout: plan => ipcRenderer.invoke('account:checkout', plan),
  accountPortal: adminPasscode => ipcRenderer.invoke('account:portal', adminPasscode),
  accountPrices: () => ipcRenderer.invoke('account:prices'),
  accountWeb: () => ipcRenderer.invoke('account:web'),
  accountOpenWeb: page => ipcRenderer.invoke('account:openWeb', page),
  accountSignOut: () => ipcRenderer.invoke('account:signOut'),
  accountTeam: a => ipcRenderer.invoke('account:team', a),
  lang: ipcRenderer.sendSync('app:lang'),
  setLanguage: l => ipcRenderer.invoke('app:setLang', l),
  onExportEvent: cb => {
    const h = (_e: unknown, ev: ExportEvent) => cb(ev)
    ipcRenderer.on('export:event', h)
    return () => ipcRenderer.off('export:event', h)
  },
  showInFolder: p => ipcRenderer.invoke('shell:showInFolder', p),
  rallyCutEstimate: (id, pre, post) => ipcRenderer.invoke('rallycut:estimate', id, pre, post),
  rallyCutChoosePath: id => ipcRenderer.invoke('rallycut:choosePath', id),
  rallyCutStart: job => ipcRenderer.invoke('rallycut:start', job),
  rallyCutCancel: () => ipcRenderer.invoke('rallycut:cancel'),
  rallyCutSegments: id => ipcRenderer.invoke('rallycut:segments', id),
  onRallyCutEvent: cb => {
    const h = (_e: unknown, ev: RallyCutEvent) => cb(ev)
    ipcRenderer.on('rallycut:event', h)
    return () => ipcRenderer.off('rallycut:event', h)
  },
  blockSpotsAvailable: () => ipcRenderer.invoke('blockspots:available'),
  blockSpotsState: id => ipcRenderer.invoke('blockspots:state', id),
  blockSpotsStart: (id, defend, roles) => ipcRenderer.invoke('blockspots:start', id, defend, roles),
  blockSpotsTrack: (id, fp, roles) => ipcRenderer.invoke('blockspots:track', id, fp, roles),
  blockSpotsCancel: () => ipcRenderer.invoke('blockspots:cancel'),
  blockSpotsExclude: (id, fp, on) => ipcRenderer.invoke('blockspots:exclude', id, fp, on),
  blockSpotsFrame: (id, time) => ipcRenderer.invoke('blockspots:frame', id, time),
  onBlockSpotsEvent: cb => {
    const h = (_e: unknown, ev: BlockEvent) => cb(ev)
    ipcRenderer.on('blockspots:event', h)
    return () => ipcRenderer.off('blockspots:event', h)
  },
  setTempoAvailable: () => ipcRenderer.invoke('settempo:available'),
  setTempoState: id => ipcRenderer.invoke('settempo:state', id),
  setTempoStart: id => ipcRenderer.invoke('settempo:start', id),
  setTempoCancel: () => ipcRenderer.invoke('settempo:cancel'),
  setTempoExclude: (id, fp, on) => ipcRenderer.invoke('settempo:exclude', id, fp, on),
  onSetTempoEvent: cb => {
    const h = (_e: unknown, ev: TempoEvent) => cb(ev)
    ipcRenderer.on('settempo:event', h)
    return () => ipcRenderer.off('settempo:event', h)
  },
  receptionTiming: (id, fp) => ipcRenderer.invoke('reception:timing', id, fp),
  receptionServe: (id, fp) => ipcRenderer.invoke('reception:serve', id, fp),
  receptionServes: id => ipcRenderer.invoke('reception:serves', id),
  receptionAvailable: () => ipcRenderer.invoke('reception:available'),
  receptionState: id => ipcRenderer.invoke('reception:state', id),
  receptionStart: id => ipcRenderer.invoke('reception:start', id),
  receptionTrack: (id, fp) => ipcRenderer.invoke('reception:track', id, fp),
  receptionTracked: id => ipcRenderer.invoke('reception:tracked', id),
  receptionCancel: () => ipcRenderer.invoke('reception:cancel'),
  onReceptionEvent: cb => {
    const h = (_e: unknown, ev: ReceptionEvent) => cb(ev)
    ipcRenderer.on('reception:event', h)
    return () => ipcRenderer.off('reception:event', h)
  },
  takeNotices: () => ipcRenderer.invoke('project:notices'),
  pickAsset: () => ipcRenderer.invoke('asset:pick'),
  saveAsset: png => ipcRenderer.invoke('asset:save', png),
  clipboardKind: () => ipcRenderer.invoke('clipboard:kind'),
  markObjectsCopied: () => ipcRenderer.invoke('clipboard:markObjects'),
  saveClipboardImage: () => ipcRenderer.invoke('clipboard:saveImage'),
  readAsset: id => ipcRenderer.invoke('asset:read', id),
  smokePickAsset: path => ipcRenderer.invoke('smoke:pickAsset', path),
  pickSlides: () => ipcRenderer.invoke('slide:pick'),
  readSlideFile: path => ipcRenderer.invoke('slide:read', path),
  slideFileTimes: paths => ipcRenderer.invoke('slide:times', paths),
  grabFrame: (matchId, sec) => ipcRenderer.invoke('slide:frame', matchId, sec),
  detectCourt: matchId => ipcRenderer.invoke('court:detect', matchId),
  courtSides: matchId => ipcRenderer.invoke('court:sides', matchId),
  smokePickSlides: paths => ipcRenderer.invoke('smoke:pickSlides', paths),
  smokeTouch: path => ipcRenderer.invoke('smoke:touch', path),
  getPalette: () => ipcRenderer.invoke('palette:get'),
  setPaletteColors: colors => ipcRenderer.invoke('palette:setColors', colors),
  savePaletteItem: (name, annotations, category) => ipcRenderer.invoke('palette:save', name, annotations, category ?? null),
  addPaletteCategory: name => ipcRenderer.invoke('palette:addCategory', name),
  renamePaletteCategory: (id, name) => ipcRenderer.invoke('palette:renameCategory', id, name),
  movePaletteCategory: (id, to) => ipcRenderer.invoke('palette:moveCategory', id, to),
  removePaletteCategory: id => ipcRenderer.invoke('palette:removeCategory', id),
  setPaletteItemCategory: (id, category) => ipcRenderer.invoke('palette:setCategory', id, category),
  removePaletteItem: id => ipcRenderer.invoke('palette:remove', id),
  movePaletteItem: (id, to) => ipcRenderer.invoke('palette:move', id, to),
  lockPaletteItem: (id, locked) => ipcRenderer.invoke('palette:lock', id, locked),
  usePaletteItem: id => ipcRenderer.invoke('palette:use', id),
  pickCompareVideo: () => ipcRenderer.invoke('compare:pickVideo'),
  openCompareVideo: path => ipcRenderer.invoke('compare:openVideo', path),
  parseCompareMatch: id => ipcRenderer.invoke('compare:parseMatch', id),
  listCompares: () => ipcRenderer.invoke('compare:list'),
  saveCompare: s => ipcRenderer.invoke('compare:save', s),
  removeCompare: id => ipcRenderer.invoke('compare:remove', id),
  chooseCompareExportPath: name => ipcRenderer.invoke('compare:choosePath', name),
  exportCompare: job => ipcRenderer.invoke('compare:export', job),
  listTeamColors: () => ipcRenderer.invoke('teamColor:list'),
  setTeamColor: (code, color) => ipcRenderer.invoke('teamColor:set', code, color),
  listLogos: () => ipcRenderer.invoke('logo:list'),
  pickLogo: code => ipcRenderer.invoke('logo:pick', code),
  removeLogo: code => ipcRenderer.invoke('logo:remove', code),
  readLogo: code => ipcRenderer.invoke('logo:read', code),
  useLogo: code => ipcRenderer.invoke('logo:use', code),
  listPacks: () => ipcRenderer.invoke('pack:list'),
  importPack: () => ipcRenderer.invoke('pack:import'),
  removePack: id => ipcRenderer.invoke('pack:remove', id),
  packRoster: () => ipcRenderer.invoke('pack:roster'),
  rosterSheet: () => ipcRenderer.invoke('roster:sheet'),
  setRosterEdits: edits => ipcRenderer.invoke('roster:setEdits', edits),
  saveCard: (name, ext, data) => ipcRenderer.invoke('card:save', name, ext, data),
  saveReportPdf: (html, name) => ipcRenderer.invoke('report:pdf', html, name),
  savePack: (manifest, photos, install) => ipcRenderer.invoke('pack:save', manifest, photos, install),
  readPackPhoto: (id, photo) => ipcRenderer.invoke('pack:readPhoto', id, photo),
  setPlayerPhoto: target => ipcRenderer.invoke('pack:setPhoto', target),
  removePlayerPhoto: target => ipcRenderer.invoke('pack:removePhoto', target),
  setPlayerCaption: (target, caption) => ipcRenderer.invoke('pack:setCaption', target, caption),
  usePackPhoto: (id, photo) => ipcRenderer.invoke('pack:usePhoto', id, photo),
  smokeImportPack: path => ipcRenderer.invoke('smoke:importPack', path),
  smokeSetPhoto: (target, path) => ipcRenderer.invoke('smoke:setPhoto', target, path),
  smokeRelocate: (id, part, path) => ipcRenderer.invoke('smoke:relocate', id, part, path),
  smokeSetLogo: (code, path) => ipcRenderer.invoke('smoke:setLogo', code, path),
  smokeClipboardImage: path => ipcRenderer.invoke('smoke:clipboardImage', path),
  smokeShot: path => ipcRenderer.invoke('smoke:shot', path),
  smokeDrag: pts => ipcRenderer.invoke('smoke:drag', pts),
  smokeRightClick: (x, y) => ipcRenderer.invoke('smoke:rightClick', x, y),
  smokeKey: key => ipcRenderer.invoke('smoke:key', key),
  smokeEditDvw: (id, code, time, to) => ipcRenderer.invoke('smoke:editDvw', id, code, time, to),
  smokeNextOpen: path => ipcRenderer.invoke('smoke:nextOpen', path),
  smokeNextSave: path => ipcRenderer.invoke('smoke:nextSave', path),
  smokeScan: folders => ipcRenderer.invoke('smoke:scan', folders),
  smokeCreateProject: (dir, init) => ipcRenderer.invoke('smoke:createProject', dir, init),
  onFlushRequest: cb => {
    const h = async (_event: unknown, id: number) => {
      let ok = false
      try { ok = await cb() } catch { /* An unexpected rejection also blocks closing. */ }
      ipcRenderer.send('app:flushed', id, ok)
    }
    ipcRenderer.on('app:flush', h)
    return () => ipcRenderer.off('app:flush', h)
  },
  onImportProgress: cb => {
    const h = (_e: unknown, p: ImportProgress) => cb(p)
    ipcRenderer.on('import:progress', h)
    return () => ipcRenderer.off('import:progress', h)
  },
}

contextBridge.exposeInMainWorld('api', api)
