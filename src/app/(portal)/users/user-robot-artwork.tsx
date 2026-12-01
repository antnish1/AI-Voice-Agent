/** Original uploaded robots, cropped using a local lightweight WebP sprite. */
type Kind="header"|"dealerships"|"users"|"active"|"permission";
const pos:Record<Kind,readonly [number,number]>={header:[0,0],dealerships:[1,0],users:[2,0],active:[0,1],permission:[1,1]};
export function UserRobotArtwork({kind}:{kind:Kind}){
 const [column,row]=pos[kind];
 return <svg className="it-stat-icon user-reference-robot" width="52" height="52" viewBox="0 0 80 80" aria-hidden="true" focusable="false"><image href="/assets/artwork/users-reference-robots.webp" x={-column*80} y={-row*80} width="240" height="160" preserveAspectRatio="none"/></svg>;
}
