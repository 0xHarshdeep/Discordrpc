// lang: JS, file: presets.js — premade RPC cards for popular games.
// Each preset maps straight onto the card shape the panel + client use:
//   title  -> [NAME]  / discord activity `details`
//   line1  -> [L1]    / activity `state`
//   line2  -> [L2]    / activity `description`
//   photo  -> [IMG]   (asset key OR https url)
//   type   -> 0 Playing 1 Streaming 2 Listening 3 Watching 4 Custom 5 Competing
//   party  -> "current/max"
//   status -> custom status text
//
// NOTE on `photo`: a bare key like "gta6" only resolves if you uploaded that
// Rich Presence asset to your Discord app (Dev Portal -> Rich Presence ->
// Art Assets). Any preset whose key has no uploaded asset falls back to an
// https url below when available, otherwise shows no image until you upload it.
'use strict';

const PRESETS = {
  'Grand Theft Auto VI': {
    title: 'Grand Theft Auto VI',
    line1: 'Playing Story Mode',
    line2: 'Standing Near Port Gelhorn',
    photo: 'gta6',
    type: 0,
    party: '1/4',
    status: 'Vice City or bust 🌴',
  },
  'Grand Theft Auto V': {
    title: 'Grand Theft Auto V',
    line1: 'Los Santos',
    line2: 'Cruising in a Bravado Banshee',
    photo: 'gta5',
    type: 0,
    party: '1/4',
    status: 'heisting',
  },
  'Minecraft': {
    title: 'Minecraft',
    line1: 'Survival Mode',
    line2: 'Mining at Y=-59',
    photo: 'minecraft',
    type: 0,
    party: '1/8',
    status: 'diamonds soon',
  },
  'Fortnite': {
    title: 'Fortnite',
    line1: 'Battle Royale',
    line2: 'In the lobby — 98 players left',
    photo: 'fortnite',
    type: 0,
    party: '1/4',
    status: 'victory royale loading',
  },
  'Valorant': {
    title: 'VALORANT',
    line1: 'Competitive',
    line2: 'Ascent — Round 12',
    photo: 'valorant',
    type: 0,
    party: '5/5',
    status: 'clutch or kick',
  },
  'Counter-Strike 2': {
    title: 'Counter-Strike 2',
    line1: 'Competitive',
    line2: 'Mirage — CT side',
    photo: 'cs2',
    type: 0,
    party: '5/5',
    status: 'eco round',
  },
  'League of Legends': {
    title: 'League of Legends',
    line1: 'Ranked Solo/Duo',
    line2: 'Summoner\u2019s Rift — Mid Lane',
    photo: 'lol',
    type: 0,
    party: '1/5',
    status: 'hard stuck plat',
  },
  'Apex Legends': {
    title: 'Apex Legends',
    line1: 'Battle Royale',
    line2: 'World\u2019s Edge — Ring 3',
    photo: 'apex',
    type: 0,
    party: '3/3',
    status: 'third party incoming',
  },
  'Roblox': {
    title: 'Roblox',
    line1: 'Playing an experience',
    line2: 'In a server with friends',
    photo: 'roblox',
    type: 0,
    party: '1/12',
    status: 'roblox > everything',
  },
  'Among Us': {
    title: 'Among Us',
    line1: 'In a lobby',
    line2: 'The Skeld',
    photo: 'amongus',
    type: 0,
    party: '4/10',
    status: 'sus',
  },
  'Elden Ring': {
    title: 'ELDEN RING',
    line1: 'The Lands Between',
    line2: 'Seeking the Elden Ring',
    photo: 'eldenring',
    type: 0,
    party: '1/1',
    status: 'git gud',
  },
  'Cyberpunk 2077': {
    title: 'Cyberpunk 2077',
    line1: 'Night City',
    line2: 'Watson — Just vibing',
    photo: 'cyberpunk',
    type: 0,
    party: '1/1',
    status: 'wake up samurai',
  },
  'Red Dead Redemption 2': {
    title: 'Red Dead Redemption 2',
    line1: 'Story Mode',
    line2: 'Riding through the Heartlands',
    photo: 'rdr2',
    type: 0,
    party: '1/1',
    status: 'outlaw life',
  },
  'CALL OF DUTY': {
    title: 'Call of Duty',
    line1: 'Multiplayer',
    line2: 'Shipment — Hardpoint',
    photo: 'cod',
    type: 0,
    party: '6/6',
    status: 'camo grinding',
  },
  'Overwatch 2': {
    title: 'Overwatch 2',
    line1: 'Competitive',
    line2: 'Role Queue — Support',
    photo: 'overwatch2',
    type: 0,
    party: '5/5',
    status: 'need healing',
  },
  'Dota 2': {
    title: 'Dota 2',
    line1: 'Ranked All Pick',
    line2: 'Mid Lane — Radiant',
    photo: 'dota2',
    type: 0,
    party: '5/5',
    status: 'mid or feed',
  },
  'Rocket League': {
    title: 'Rocket League',
    line1: 'Competitive 2v2',
    line2: 'Champions Field',
    photo: 'rocketleague',
    type: 0,
    party: '2/2',
    status: 'what a save!',
  },
  'PUBG: BATTLEGROUNDS': {
    title: 'PUBG: BATTLEGROUNDS',
    line1: 'Battle Royale',
    line2: 'Erangel — Top 10',
    photo: 'pubg',
    type: 0,
    party: '2/4',
    status: 'chicken dinner soon',
  },
  'Terraria': {
    title: 'Terraria',
    line1: 'Master Mode',
    line2: 'Building a base in the Jungle',
    photo: 'terraria',
    type: 0,
    party: '1/8',
    status: 'eye of cthulhu next',
  },
  'Stardew Valley': {
    title: 'Stardew Valley',
    line1: 'Year 2, Spring',
    line2: 'Tending the farm',
    photo: 'stardew',
    type: 0,
    party: '1/4',
    status: 'married to Abigail',
  },
  'The Finals': {
    title: 'THE FINALS',
    line1: 'Quick Cash',
    line2: 'Kyoto 1568',
    photo: 'thefinals',
    type: 0,
    party: '3/3',
    status: 'wrecking the arena',
  },
  'Dead by Daylight': {
    title: 'Dead by Daylight',
    line1: 'Survivor',
    line2: 'Escaping The Entity',
    photo: 'dbd',
    type: 0,
    party: '4/4',
    status: 'gen rushing',
  },
  'Sea of Thieves': {
    title: 'Sea of Thieves',
    line1: 'Sailing the Sea',
    line2: 'Chasing a Skeleton Fort',
    photo: 'seaofthieves',
    type: 0,
    party: '4/4',
    status: 'yarr',
  },
  'Baldur\u2019s Gate 3': {
    title: 'Baldur\u2019s Gate 3',
    line1: 'Act 2',
    line2: 'Exploring the Shadow-Cursed Lands',
    photo: 'bg3',
    type: 0,
    party: '1/4',
    status: 'roleplay as durge',
  },
};

// deterministic option list for the select menu (Discord caps at 25 options)
function presetOptions() {
  return Object.keys(PRESETS).slice(0, 25).map((name, idx) => ({
    label: name,
    value: `preset:${idx}`,
  }));
}

function presetByIndex(idx) {
  const name = Object.keys(PRESETS)[Number(idx)];
  return name ? { name, card: PRESETS[name] } : null;
}

module.exports = { PRESETS, presetOptions, presetByIndex };
