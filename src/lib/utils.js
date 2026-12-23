import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * Merges class names with Tailwind CSS conflict resolution.
 *
 * @param {...(string|undefined|null|boolean|object)} inputs - Class name values to merge.
 * @returns {string} The merged class string with Tailwind conflicts resolved.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs))
}
