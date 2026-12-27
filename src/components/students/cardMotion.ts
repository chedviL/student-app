/** The parts of a student or alumni card appear one after the other. */

export const cardVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { delayChildren: 0, staggerChildren: 0.03 } },
};

export const cardItemVariants = {
  hidden: { y: 16, opacity: 0 },
  visible: { y: 0, opacity: 1, transition: { duration: 0.2 } },
};
