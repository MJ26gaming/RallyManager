/* A rally weekend, from the drive out to the report. The parts live in ./rally/. */
export { AGGRO, SURF_NAME, entryOf, clock } from './rally/base';
export {
  startProblems,
  hasNight,
  LIGHTS,
  buyLights,
  beginRally,
  hireStandIn,
  toggleTire,
  driveOut,
  vanPrice,
  fromVan,
  techCheck,
  fixTech,
  passTech,
  RECCE,
  reccesAt,
  doRecce,
  type Recce,
} from './rally/start';
export { loopOf, loopStages, takenTires, presetTires, mountTire, carryTire, buyAtEvent, startLoop, type Preset } from './rally/fitting';
export { ruts, skyOf, paceFactors, incidentRisk, mechRisk, SETTING, settingPace, settingFor, type Setting } from './rally/pace';
export { runStage, standings, drive, moved } from './rally/stage';
export { eventFactor, sf, speedFactors, stageFactors } from './rally/speed';
export { snagChoices, strapOdds, fixOdds, resolveSnag, retire, type SnagChoice } from './rally/snag';
export {
  need,
  byNeed,
  workers,
  sharedHere,
  taskMinutes,
  suits,
  assign,
  askMinutes,
  scrounge,
  donors,
  scroungeOdds,
  servicePlan,
  sleepPlan,
  sleepFatigue,
  autoAssign,
  doService,
  type Need,
  type Worker,
} from './rally/service';
export { MAX_LATE, legOf, MEND, rejoinOffer, rejoin } from './rally/rejoin';
export { buildReport, closeRally } from './rally/finish';
export { fightOf, history, onPaper, saves, stakes, tale, type Fight, type Foe } from './rally/fight';
