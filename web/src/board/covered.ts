import { computed, onBeforeUnmount, ref } from 'vue'

const covers = ref(0)

/** True while a full-screen view hides the board: the 3D scene then stops rendering. */
export const boardCovered = computed(() => covers.value > 0)

/** Call in the setup of a full-screen view that hides the board completely. */
export function coverBoard(): void {
  covers.value++
  onBeforeUnmount(() => covers.value--)
}
