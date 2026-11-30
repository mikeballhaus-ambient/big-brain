import { config, library } from "@fortawesome/fontawesome-svg-core";
import {
  faArrowsRotate,
  faChevronDown,
  faComments,
  faGear,
  faMoon,
  faPaperPlane,
  faSliders,
  faSpinner,
  faSun,
  faWandMagicSparkles,
} from "@fortawesome/free-solid-svg-icons";

/** SVG + CSS handled here; do not inject FA CSS twice. */
config.autoAddCss = false;

library.add(
  faComments,
  faWandMagicSparkles,
  faGear,
  faSliders,
  faSun,
  faMoon,
  faPaperPlane,
  faArrowsRotate,
  faChevronDown,
  faSpinner,
);