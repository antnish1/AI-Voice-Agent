/** Robot illustrations cropped from the reference artwork supplied for this page. */
type RobotKind="hero"|"total"|"configured"|"draft"|"deployed";
const positions:Record<RobotKind,readonly [number,number]>={
 hero:[2,1],total:[1,0],configured:[2,0],draft:[0,1],deployed:[1,1],
};
export function ReferenceAgentRobot({kind}:{kind:RobotKind}){
 const [col,row]=positions[kind];
 return <svg className="reference-robot-summary-icon" viewBox="0 0 80 80" role="presentation" aria-hidden="true" focusable="false">
  <image href="/assets/artwork/agents-robots-reference.webp" x={-col*80} y={-row*80} width="240" height="160" preserveAspectRatio="none"/>
 </svg>;
}
