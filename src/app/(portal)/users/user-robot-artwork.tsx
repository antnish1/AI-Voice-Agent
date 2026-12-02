import Image from "next/image";
/** Individual original 450×420 uploaded robot illustrations, not sprite crops. */
type Kind="header"|"dealerships"|"users"|"active"|"permission";
const assets:Record<Kind,string>={
 header:"/assets/artwork/users-header.webp",
 dealerships:"/assets/artwork/users-dealerships.webp",
 users:"/assets/artwork/users-users.webp",
 active:"/assets/artwork/users-active.webp",
 permission:"/assets/artwork/users-permission.webp",
};
export function UserRobotArtwork({kind}:{kind:Kind}){
 return <Image className="it-stat-icon user-reference-robot" src={assets[kind]} width={450} height={420} alt="" aria-hidden="true" unoptimized style={{objectFit:"contain"}}/>;
}
