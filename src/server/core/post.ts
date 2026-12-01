import { reddit } from '@devvit/web/server';
import { utcDayKey } from '../../shared/week';

// Le post de la donne du jour. Le titre reste en anglais : il est lu dans
// le fil, par tout le monde.
export const createPost = async () => {
  return await reddit.submitCustomPost({
    title: `Kora: the FapFap deal of ${utcDayKey(new Date())}`,
  });
};
