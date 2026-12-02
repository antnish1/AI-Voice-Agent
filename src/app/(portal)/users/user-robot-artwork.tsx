import Image from "next/image";
/** Individual original 450×420 uploaded robot illustrations, not sprite crops. */
type Kind="header"|"dealerships"|"users"|"active"|"permission";
const assets:Record<Kind,string>={
 header:"/assets/robot-icons/voice-laptop.png",
 dealerships:"/assets/robot-icons/modules.png",
 users:"/assets/robot-icons/users.png",
 active:"/assets/robot-icons/team.png",
 permission:"/assets/robot-icons/security.png",
};
export function UserRobotArtwork({kind}:{kind:Kind}){
 return <Image className="it-stat-icon user-reference-robot" src={assets[kind]} width={450} height={420} alt="" aria-hidden="true" unoptimized style={{objectFit:"contain"}}/>;
}
