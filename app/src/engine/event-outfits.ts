const files = import.meta.glob<string>(
  '../../../assets/characters/models/{club_*,test_*,ferry_captain}/*.glb',
  {eager:true,import:'default',query:'?url&inline'},
);

// Keep the authored GLBs as the source of truth and inline them for the standalone stages.
export const eventOutfits = new Map(
  Object.entries(files).map(([path,url])=>[path.slice(path.lastIndexOf('/')+1,-4),url]),
);
