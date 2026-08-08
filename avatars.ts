import fox from "@/assets/avatars/fox.png";
import panda from "@/assets/avatars/panda.png";
import cat from "@/assets/avatars/cat.png";
import robot from "@/assets/avatars/robot.png";
import frog from "@/assets/avatars/frog.png";
import owl from "@/assets/avatars/owl.png";

export const AVATAR_IMAGES: Record<string, string> = { fox, panda, cat, robot, frog, owl };
export const AVATAR_KEYS = ["fox", "panda", "cat", "robot", "frog", "owl"];

export function avatarSrc(key: string) {
  return AVATAR_IMAGES[key] ?? fox;
}
