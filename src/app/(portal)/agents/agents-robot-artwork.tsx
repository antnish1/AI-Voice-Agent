import Image from "next/image";
/** Original uploaded individual robot icons, rendered without sprite cropping. */
type RobotKind="hero"|"total"|"configured"|"draft"|"deployed";
const assets:Record<RobotKind,string>={
 hero:"/assets/robot-icons/voice-workstation.png",
 total:"/assets/robot-icons/voice-agent.png",
 configured:"/assets/robot-icons/laptop.png",
 draft:"/assets/robot-icons/idle-agent.png",
 deployed:"/assets/robot-icons/active-agent.png",
};
export function ReferenceAgentRobot({kind}:{kind:RobotKind}){
 return <Image className="reference-robot-summary-icon" src={assets[kind]} width={450} height={420} alt="" aria-hidden="true" unoptimized style={{objectFit:"contain"}}/>;
}
