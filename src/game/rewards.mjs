export const soloMilestones=[35,70,100];
export const rewardAmount=milestone=>milestone===100?15:[35,70].includes(milestone)?10:0;
export const rewardDay=now=>Math.floor((now/1000+175*60)/86400); // Hub reset: 00:05 UTC+3
