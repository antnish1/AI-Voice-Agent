import Image from "next/image";
/** Original uploaded individual robot icons, rendered without sprite cropping. */
type RobotKind="hero"|"total"|"configured"|"draft"|"deployed";
const assets:Record<RobotKind,string>={
 hero:"/assets/artwork/agents-conversation-robot.jpeg",
 total:"/assets/artwork/agents-total.webp",
 configured:"/assets/artwork/agents-configured.webp",
 draft:"/assets/artwork/agents-draft.webp",
 deployed:"/assets/artwork/agents-deployed.webp",
};
export function ReferenceAgentRobot({kind}:{kind:RobotKind}){
 return <Image className="reference-robot-summary-icon" src={assets[kind]} width={450} height={420} alt="" aria-hidden="true" unoptimized style={{objectFit:"contain"}}/>;
}
