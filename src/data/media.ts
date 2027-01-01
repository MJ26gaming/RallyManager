/** Media packages sold to competitors. Prices are estimates of the going rate. */
export type MediaKind = 'amateur' | 'pro' | 'posts' | 'film';
/** `reach` drives reputation and sponsors, `joy` is how good it feels to have. */
export interface MediaPack {
  id: MediaKind;
  name: string;
  price: [number, number];
  reach: number;
  joy: number;
  detail: string;
  pitch: string[];
}
export const MEDIA: MediaPack[] = [
  {
    id: 'amateur',
    name: 'One amateur photographer',
    price: [40, 65],
    reach: 0.5,
    joy: 3,
    detail: 'A folder of photos, some of them of your car',
    pitch: [
      'Hey saw you on the entry list! I shoot rally for fun, $ for everything I get of you',
      'I have a new lens and a folding chair. $ for the weekend.',
    ],
  },
  {
    id: 'pro',
    name: 'Professional photo package',
    price: [150, 300],
    reach: 1.6,
    joy: 4,
    detail: '20 to 30 edited photos from several stages',
    pitch: ['I will be at every spectator stage. Edited set within ten days.', 'Two photographers, service park portraits included.'],
  },
  {
    id: 'posts',
    name: 'Photos and edited posts',
    price: [320, 480],
    reach: 2.6,
    joy: 4,
    detail: 'Edited photos, plus short clips and captions ready to post',
    pitch: [
      'We write the captions, tag your sponsors and make you look organized.',
      'Your sponsors want posts, not a folder. We do posts.',
    ],
  },
  {
    id: 'film',
    name: 'Stage video and drone',
    price: [650, 1100],
    reach: 4,
    joy: 6,
    detail: 'A three-minute edit with drone, in-car and stage footage',
    pitch: ['Licensed drone pilot, two cameras, and a guy who knows the access roads.', 'You will watch it forty times. Everyone does.'],
  },
];
export const pack = (id: MediaKind) => MEDIA.find((m) => m.id === id)!;
