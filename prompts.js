/**
 * YASHRAJ FRAMES – AI STUDIO
 * Prompt Data Library
 * 
 * Note: Sample prompt texts below are clearly marked sample placeholders
 * for demonstration purposes within this workspace. Replace or expand with
 * your photography studio's proprietary production prompts.
 */

const prompts = [
  {
    id: 1,
    title: "Royal Cinematic Heritage Portrait",
    category: "Cinematic",
    description: "Opulent regal lighting, deep midnight velvet tones, and antique gold embroidery enhancement.",
    thumbnail: "assets/prompts/01.jpeg",
    referenceImage: "assets/prompts/01.jpeg",
    prompt: `A cinematic, high-energy movie-poster style portrait featuring the exact person from the reference image, maintaining their facial features, structure, and identity unchanged. The composition includes a large, double-exposure effect with a moody, dark background dominated by striking crimson-red and charcoal-black tones. In the background, a massive, distressed 3D typographic text reads "[YOUR NAME]" in gritty, textured red letters. Below it, a sleek handwritten cursive signature overlay reads "[YOUR LAST NAME]". In the foreground, the full-body character stands under a dramatic overhead spotlight on a wet, reflective industrial concrete floor. The lighting features harsh backlighting and glowing red neon geometric light frames. Gritty textures, flying dust particles, cinematic atmosphere, motivational text elements like 'FOCUS. DISCIPLINE. CONSISTENCY.' and 'Stay Low. Build High.' subtly placed in the corners, 8k resolution, masterpiece.`,
    featured: true,
    tags: [ "Portrait", "Cinematic", "Heritage", "Studio"]
  },
  {
    id: 2,
    title: "Cinematic Posing boy",
    category: "Cinematic",
    description: "Twilight courtyard warmth, floating floral petals, and heirloom gold jewelry brilliance.",
    thumbnail: "assets/prompts/02.jpeg",
    referenceImage: "assets/prompts/02.jpeg",
    prompt: `​A high-end, editorial fashion collage poster design. The design features four precisely stacked, horizontal panels with rounded corners in the background. Each panel contains a different, monochromatic black and white cinematic portrait of the man in various stylish fashion poses (e.g., looking up with sunglasses, looking down, and a close-up without sunglasses). All B&W portraits must preserve the unique facial identity, facial structure, and expression of the subject for seamless consistency. In the foreground, a detailed full-color cutout of the same man stands confidently, wearing a deep red, untucked oversized button-down shirt, black pants, black sunglasses, and black loafers. His pose is confident, standing, with hands relaxed, exactly as in the reference pose. The color palette is restricted to monochrome background and sharp red/black foreground. Clean composition, precise masking, high resolution, minimalist presentation`,
    featured: true,
    tags: ["Wedding", "Royal", "Ceremony", "Traditional", "Evening"]
  },
  {
    id: 3,
    title: "Birthday poses!!",
    category: "Birthday",
    description: "Museum-grade heritage photo reconstruction, scratch and crease removal with balanced tonal fidelity.",
    thumbnail: "assets/prompts/03.jpeg",
    referenceImage: "assets/prompts/03.jpeg",
    prompt: `A modern, celebratory birthday-themed editorial poster design on a solid black background. CRITICAL REQUIREMENT: The face, facial features, bone structure, hairstyle, and identity of the subject must be identical to the provided reference photo—do not alter, morph, or replace the face with a generic AI face. In the top-left section, bold, clean 3D white typography reads "HAPPY BIRTHDAY!" with a gift icon and a cursive subtitle reading "Wishing you a cinematic year!". The right and lower background features a vertical stack of four rounded rectangular panels containing black and white cinematic portraits of the exact same man. In the foreground, a full-color cutout of the same man with a white outline border, wearing a dusty pink unbuttoned shirt over a white t-shirt and dark sunglasses, striking a confident pose. High-contrast lighting, sharp composition, perfect face consistency.`,
    featured: true,
    tags: ["Birthday", "Cinematic", "Sepia", "Vintage", "Fine Art"]
  },
  {
    id: 4,
    title: "cinematic girl portrait",
    category: "Portrait",
    description: "Dramatic chiaroscuro studio lighting, intense tonal depth, and tactile textile definition.",
    thumbnail: "assets/prompts/04.jpeg",
    referenceImage: "assets/prompts/04.jpeg",
    prompt: `A modern, aesthetic multi-panel editorial collage poster design on a clean off-white background with teal and turquoise brushstroke accents and tiny floral illustrations. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair texture, and identity of the subject must strictly match the provided reference photo without any changes, alterations, or generic AI replacement. The design features an artistic mosaic of multiple split and full panels containing a mix of vibrant full-color portraits and cinematic black-and-white close-ups of the exact same subject in various outfits and expressions. Large, elegant cursive typography in the top-left reads "Her" with a small heart icon, accompanied by subtitle text "SAME GIRL. DIFFERENT SHADES.". Other panels include minimal text elements like "CUTE, CHAOTIC, REAL, KIND, TALENTED, UNFILTERED, HER." and "Just a girl who feels everything.". High-resolution editorial styling, clean grid composition, absolute face consistency.`,
    featured: true,
    tags: ["Portrait", "Cinematic", "Monochrome", "Editorial", "Studio"]
  },
  {
    id: 5,
    title: "Bride Cinematic Memory rounded",
    category: "Wedding",
    description: "Warm golden flame Bride reflections, shimmering silk highlights, and festive bokeh ambiance.",
    thumbnail: "assets/prompts/05.jpeg",
    referenceImage: "assets/prompts/05.jpeg",
    prompt: `A grand, elegant wedding editorial album poster design featuring a bright ivory background with soft, glowing gold floral elements, glowing feathers, and artistic botanical overlays. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, and identity of the subject must strictly match the provided reference photo without any changes, alterations, or generic AI replacement. The central focus is a full-body portrait of the subject in the foreground, wearing a heavy traditional red and embroidered bridal lehenga, matching chura, traditional jewelry, and a veil. Surrounding the central figure is an artistic collage layout consisting of multiple rectangular and square photo frames (some in vibrant full-color wedding lighting and others in cinematic black and white) showcasing different candid moments and close-up portraits of the exact same subject. In the bottom right section, elegant cursive typography reads "Enjoy The Bride Moment". High-end wedding photography styling, clean framing, absolute face consistency.`,
    featured: true,
    tags: ["Wedding", "Traditional", "Portrait", "Warm Light", "Celebration"]
  },
  {
    id: 6,
    title: "Bride Cinematic side portrait",
    category: "Wedding",
    description: "Gentle northern window diffusion, organic wool textures, and soft pastel neutral palette.",
    thumbnail: "assets/prompts/06.jpeg",
    referenceImage: "assets/prompts/06.jpeg",
    prompt: `A modern, elegant wedding photo editing layout on a clean white background. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, and identity of the subject must strictly match the provided reference photo without any changes, alterations, or generic AI replacement. On the left foreground, a full-body cutout of the subject stands wearing a heavy traditional red and gold embroidered bridal lehenga with traditional jewelry and a veil. In the upper right background, a vertical column of four slanted, rounded rectangular panels features different close-up portraits and candid shots of the exact same subject in bridal attire. In the bottom right section, elegant cursive typography displays the name "[YOUR NAME]" with a small subtitle text reading "Choundeshwari Digital" underneath. High-end professional bridal album design, sharp focus, absolute face consistency.`,
    featured: true,
    tags: ["Wedding", "Traditional", "Portrait", "Warm Light", "Celebration"]
  },
  {
    id: 7,
    title: "Golden Hour Cinematic Couple",
    category: "Couple",
    description: "Warm sunset rim lighting, romantic silhouette gradients, and gentle wind-blown motion blur.",
    thumbnail: "assets/prompts/13.jpg",
    referenceImage: "assets/prompts/13.jpg",
    prompt: `A romantic, high-end editorial couple photo collage poster on a clean white background with subtle torn-paper edge overlays. ABSOLUTE REQUIREMENT: The faces, exact facial features, bone structures, eyes, smiles, hairstyles, and identities of both individuals from the provided reference photos must strictly match without any alterations, morphing, or generic AI face changes. The background consists of a grid layout of multiple candid, cinematic monochrome (black-and-white) portraits showcasing romantic, affectionate moments of the couple. In the center foreground, a full-color torn-edge cutout of the same couple embracing warmly—the woman in an elegant traditional saree and the man in a light-colored ethnic kurta. In the lower-center section, stylish handwritten cursive typography reads "[NAME 1] ❤ [NAME 2]" with a red heart icon between them, followed by a custom date "[DATE]" in a clean sans-serif font below. High-contrast editorial photography, warm romantic lighting, absolute face consistency for both subjects.`,
    featured: true,
    tags: ["Couple", "Cinematic", "Golden Hour", "Outdoor", "Romantic"]
  },
  {
    id: 8,
    title: "cute kid birthday gift",
    category: "Birthday",
    description: "Birthday kid gift, celebratory motion energy, and gilded architectural framing.",
    thumbnail: "assets/prompts/07.jpeg",
    referenceImage: "assets/prompts/07.jpeg",
    prompt: `A professional studio birthday portrait design on a moody, dark grey textured background. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, expression, and identity of the subject must strictly match the provided reference photo without any changes, alterations, or generic AI replacement. The subject is sitting gracefully on a vintage cream-colored retro scooter with gold accents and spoked wheels. Elegant typographic elements on the right side include the text ". H A P P Y ." in small letters, "Birthday" in a large pink cursive font, followed by "TO OUR LITTLE PRINCESS" and a large "4TH BIRTHDAY" graphic with a small heart icon. Professional studio lighting, cinematic shadows, glossy floor reflection, absolute face consistency.`,
    featured: false,
    tags: ["Birthday", "Festival", "Ceremony", "Culture"]
  },
  {
    id: 9,
    title: "Cute boy Standing Pose",
    category: "Cinematic",
    description: "Cute boy Standing Pose, neutral grey background, and shadowless facial clarity.",
    thumbnail: "assets/prompts/08.jpeg",
    referenceImage: "assets/prompts/08.jpeg",
    prompt: `A creative and stylish studio portrait setup featuring a warm, rustic indoor background with moody lighting and hanging vintage Edison light bulbs. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, hair, and identity of the subject must strictly match the provided reference photo without any changes, alterations, or generic AI replacement. In the foreground, a full-body portrait of the subject stands confidently, leaning slightly against a wooden shelving unit, wearing a beige graphic t-shirt, light blue cargo pants, and white sneakers. To the left, a tall wooden shelving unit with separate stacked cubbies features individual smaller versions of the exact same subject posing differently in each box (reading a book, holding a toy, resting their head, etc.). Beside each cubby, large vertical marquee letters with warm glowing light bulbs spell out the name "YOUR NAME". Cinematic lighting, rich wooden textures, professional depth of field, absolute face consistency.`,
    featured: false,
    tags: ["Cinematic", "Studio", "Official", "Clean"]
  },
  {
    id: 10,
    title: "Boy cinematic Portraiture",
    category: "Cinematic",
    description: "Timeless princely aesthetic, emerald kundan jewels, and rich crimson velvet framing.",
    thumbnail: "assets/prompts/09.jpeg",
    referenceImage: "assets/prompts/09.jpeg",
    prompt: `A high-end, artistic studio portrait poster design with a warm, textured beige and brown grunge background featuring dramatic ink splatters and splashes. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, hair texture, and identity of the subject must strictly match the provided reference photo without any changes, alterations, or generic AI replacement. On the right side, a full-body cutout of the subject stands leaning against a clean white block, wearing a black shirt, white ethnic dhoti with gold trim, dark sunglasses, a watch, and stylish black-and-white sneakers. On the left side, a large, dramatic close-up portrait of the exact same subject is blended seamlessly into the background with a soft double-exposure effect. In the lower-left section, elegant cursive typography displays the name "[YOUR NAME]" topped with a small graphic crown and a subtitle below reading "— LITTLE PRINCE —" with royal decorative flourishes. Professional studio lighting, cinematic contrast, absolute face consistency.`,
    featured: true,
    tags: ["Cinematic", "Traditional", "Heritage", "Artistic"]
  },
  {
    id: 11,
    title: "First Birthday Joyful Milestone",
    category: "Birthday",
    description: "Playful pastel party aesthetics, bright airy mood, and celebratory cake smash framing.",
    thumbnail: "assets/prompts/12.jpeg",
    referenceImage: "assets/prompts/12.jpeg",
    prompt: `A professional birthday poster design on a clean, soft cream-colored background accented with pastel blue tones, floating balloons, stars, hearts, and cute teddy bears at the bottom. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. On the left side, a large number "1" shaped photo frame holds a vertical mosaic of smaller panels showing different candid portraits of the exact same subject. In the upper right section, a large monochrome (black-and-white) portrait of the subject is artistically blended into the background. In the foreground, a full-color portrait of the subject sitting down. In the middle right, elegant typography reads "HAPPY Birthday" followed by the name "[YOUR NAME]" in large blue script with a small crown icon, and subtitle text reading "Our Little Prince" and "365 DAYS OF LOVE, LAUGHTER & PURE JOY". High-resolution studio lighting, clean graphic layout, absolute face consistency.`,
    featured: false,
    tags: ["Birthday", "Baby Photography", "Celebration", "Studio"]
  },
  {
  id: 12,
  title: "Queen of Beauty Editorial Collage",
  category: "Editorial Portrait",
  description: "Aesthetic circular mosaic framing, elegant emerald green gown styling, and romantic typographic accents.",
  thumbnail: "assets/prompts/14.jpg",
  referenceImage: "assets/prompts/14.jpg",
  prompt: `A high-end, romantic editorial collage poster design on a clean off-white background adorned with floating pink butterflies, red hearts, and a daisy flower accent. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. The background features a large curved arc arrangement containing multiple stacked black-and-white portraits showcasing different expressive close-ups of the exact same subject. In the foreground, a vibrant full-color cutout of the same subject wearing an elegant long dark-green heavily embroidered gown. In the central circle and surrounding areas, stylish script typography reads "Queen of Beauty" and "I Love you", with the name "YOUR NAME" in a large cursive font at the bottom alongside the phrase "Capture the moment" and a heartbeat line icon. High-end fashion editorial photography, soft lighting, absolute face consistency.`,
  featured: false,
  tags: ["Editorial", "Fashion", "Portrait", "Collage"]
},
{
  id: 13,
  title: "Cinematic Heritage Birthday Poster",
  category: "Birthday",
  description: "Dramatic triple-panel vertical split layout, moody crimson historic monument background, and elegant handwritten birthday typography.",
  thumbnail: "assets/prompts/15.jpg",
  referenceImage: "assets/prompts/15.jpg",
  prompt: `A cinematic vertical triple-panel poster design[cite: 15]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes[cite: 15]. The left and right side panels feature large, high-contrast monochrome (black-and-white) close-up side profiles of the exact same subject smiling[cite: 15]. The center panel features a deep crimson-red and dark moody background displaying an ancient historic stone pavilion and steps at twilight[cite: 15]. In the center foreground, a full-length portrait of the subject wearing an elegant light-colored traditional lehenga with sheer dupatta and earrings[cite: 15]. At the top of the central panel, elegant golden cursive typography reads "Happy Birthday"[cite: 15]. Hyperrealistic photography, dramatic lighting, absolute face consistency[cite: 15].`,
  featured: false,
  tags: ["Birthday", "Cinematic", "Portrait", "Editorial"]
},
{
  id: 14,
  title: "Cinematic Double-Exposure Editorial Portrait",
  category: "Editorial Portrait",
  description: "Moody dark background, striking double-exposure profile overlays, and casual stylish streetwear fashion framing.",
  thumbnail: "assets/prompts/16.jpg",
  referenceImage: "assets/prompts/16.jpg",
  prompt: `A cinematic, moody double-exposure portrait poster design on a dark, textured charcoal-black background[cite: 16]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes[cite: 16]. The background features large, semi-transparent double-exposure side-profile portraits of the exact same subject—one side showing a smiling profile and the other wearing dark sunglasses[cite: 16]. In the foreground center, a full-length portrait of the subject walking forward, wearing an unbuttoned teal-green overshirt over a white tank top, dark cargo pants, and white sneakers, with hands casually in pockets[cite: 16]. Dramatic studio spotlighting, cinematic depth of field, absolute face consistency[cite: 16].`,
  featured: false,
  tags: ["Editorial", "Streetwear", "Portrait", "Cinematic"]
},
{
  id: 15,
  title: "Minimalist Elegance Birthday Collage",
  category: "Birthday",
  description: "Sophisticated sunlit aesthetic, stacked rounded photo frames, crisp white linen attire, and golden typography accents.",
  thumbnail: "assets/prompts/17.jpg",
  referenceImage: "assets/prompts/17.jpg",
  prompt: `A bright, minimalist birthday poster design on a clean, sun-dappled off-white background with subtle leaf shadows and gold border accents[cite: 17]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes[cite: 17]. On the left side, a full-length standing portrait of the subject wearing a white button-down linen shirt, beige trousers, clear glasses, and brown leather loafers, casually holding sunglasses[cite: 17]. On the right side, a stacked column of three white-bordered rounded rectangular panels displaying different close-up portraits of the exact same subject in various expressions and eyewear[cite: 17]. At the bottom right, elegant typography reads "H A P P Y" above a flowing gold script "Birthday", with subtitle text reading "KEEP SHINING" accompanied by a tiny crown icon[cite: 17]. High-end fashion editorial look, soft natural lighting, absolute face consistency[cite: 17].`,
  featured: false,
  tags: ["Birthday", "Minimalist", "Portrait", "Editorial"]
},
{
  id: 16,
  title: "Arch Mosaic Birthday Poster",
  category: "Birthday",
  description: "Aesthetic semi-circular arched frame mosaic, elegant dark green overshirt styling, and custom typography accents.",
  thumbnail: "assets/prompts/18.jpg",
  referenceImage: "assets/prompts/18.jpg",
  prompt: `A stylish, modern birthday poster design on a clean light-grey studio background[cite: 18]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes[cite: 18]. The background features a large semi-circular arched mosaic containing multiple black-and-white panels showing different candid portraits and poses of the exact same subject wearing a cap and sunglasses[cite: 18]. In the foreground center, a full-length portrait of the subject wearing an unbuttoned dark green overshirt, white pants, a wristwatch, and white sneakers[cite: 18]. On the left and right sides, sleek typography reads "Happy BIRTHDAY" and "YOUR NAME" with a crown graphic, accompanied by inspirational subtitle blocks[cite: 18]. Professional editorial styling, clean lighting, absolute face consistency[cite: 18].`,
  featured: false,
  tags: ["Birthday", "Editorial", "Portrait", "Collage"]
},
{
  id: 17,
  title: "Executive Double-Exposure Birthday Poster",
  category: "Birthday",
  description: "Sophisticated corporate aesthetic with layered executive portraiture, plush armchair seating, and bold purple typography.",
  thumbnail: "assets/prompts/19.jpg",
  referenceImage: "assets/prompts/19.jpg",
  prompt: `An executive birthday poster on a light off-white background with subtle background graphics. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. In the foreground, the subject sits cross-legged in a stylish formal suit and loafers on a plush orange armchair. Blended into the background are two larger double-exposure portraits of the exact same subject—one smiling close-up and one waist-up figure clapping. At the top, bold purple script reads "HAPPY Birthday" above clean custom text for the name and date. Professional studio lighting, executive styling, absolute face consistency.`,
  featured: false,
  tags: ["Birthday", "Executive", "Portrait", "Corporate"]
},
{
  id: 18,
  title: "Bold Typographic Birthday Poster",
  category: "Birthday",
  description: "High-contrast dark aesthetic with massive red block typography, casual oversized shirt styling, and handwritten script accents.",
  thumbnail: "assets/prompts/20.jpg",
  referenceImage: "assets/prompts/20.jpg",
  prompt: `A bold and modern typographic birthday poster design on a solid dark black background[cite: 16]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes[cite: 16]. In the upper background, massive bold red sans-serif block lettering spells out "HAPPY BIRTHDAY"[cite: 16]. In the center foreground, a full-length portrait of the subject standing casually in an oversized white shirt with rolled sleeves, blue loose-fit jeans, and white sneakers[cite: 16]. Below the main heading, white handwritten script typography reads "to my" on the left and "little brother" on the right[cite: 16]. High-contrast studio lighting, sharp editorial framing, absolute face consistency[cite: 16].`,
  featured: false,
  tags: ["Birthday", "Typographic", "Minimalist", "Editorial"]
},
{
  id: 19,
  title: "Calendar Widget Aesthetic Birthday Poster",
  category: "Birthday",
  description: "Monochrome dark background with a smartphone mirror selfie aesthetic, custom calendar widget overlay, and glowing birthday typography.",
  thumbnail: "assets/prompts/21.jpeg",
  referenceImage: "assets/prompts/21.jpeg",
  prompt: `A stylish, aesthetic birthday poster design on a moody, dark charcoal-black background featuring soft floral elements at the bottom[span_0](start_span)[span_0](end_span). ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes[span_1](start_span)[span_1](end_span). In the background, a large monochrome (black-and-white) mirror selfie portrait of the exact same subject holding a smartphone[span_2](start_span)[span_2](end_span). Overlaid in the lower-left section is a sleek, dark-themed digital calendar widget displaying a month grid with a highlighted birth date, year indicator "2003", and month number "04[span_3](start_span)"[span_3](end_span). Next to the calendar widget is a small rounded rectangular photo frame showing a color portrait of the subject holding a bouquet of roses[span_4](start_span)[span_4](end_span). At the bottom, bold white lettering reads "Happy" followed by a glowing gold cursive script reading "Birthday[span_5](start_span)"[span_5](end_span). High-end smartphone aesthetic, moody editorial lighting, absolute face consistency[span_6](start_span)[span_6](end_span).`,
  featured: false,
  tags: ["Birthday", "Aesthetic", "Calendar", "Editorial"]
},
{
  id: 20,
  title: "College Aesthetic Birthday Collage",
  category: "Birthday",
  description: "Warm glowing sunlit aesthetic with torn paper collage framing, student ID lanyard styling, and pastel typography.",
  thumbnail: "assets/prompts/22.jpeg",
  referenceImage: "assets/prompts/22.jpeg",
  prompt: `A warm, sun-drenched aesthetic birthday poster design on a soft beige background adorned with cute hand-drawn doodles of butterflies, planets, and floral sketches[span_0](start_span)[span_0](end_span). ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes[span_1](start_span)[span_1](end_span). In the center foreground, a full-color portrait of the subject wearing a floral sleeveless top and a student ID lanyard around the neck[span_2](start_span)[span_2](end_span). Surrounding the central figure is an artistic torn-paper photo collage featuring multiple smaller portrait frames showing different candid expressions of the exact same subject[span_3](start_span)[span_3](end_span). At the bottom, bold green-blue serif typography reads "HAPPY BIRTHDAY" with the word "Girl" in elegant cursive script underneath[span_4](start_span)[span_4](end_span). Soft dreamy lighting, whimsical scrapbook editorial style, absolute face consistency[span_5](start_span)[span_5](end_span).`,
  featured: false,
  tags: ["Birthday", "Aesthetic", "Collage", "Editorial"]
},
{
  id: 21,
  title: "Ultra-High-Resolution 4K Fidelity Upscale",
  category: "Upscaling & Restoration",
  description: "Ultra-high-resolution 4K fidelity upscale preserving absolute identity, original facial anatomy, authentic textures, and native lighting without stylization.",
  thumbnail: "assets/prompts/23.png",
  referenceImage: "assets/prompts/23.png",
  prompt: `Ultra-high-resolution 4K upscaling based on a given reference image. Absolute fidelity to the original facial anatomy, proportions, and identity. Maintain expression, gaze, pose, camera angle, framing, and perspective without distortion. Clothing, hair, skin, and background elements must remain unchanged in structure, placement, and design. Restore fine details with natural realism. Enhance pores, fine lines, hair strands, eyelashes, fabric weaves, seams, and material edges without adding stylization. Maintain the original color science, white balance, and tonal relationships exactly as captured. Lighting direction, intensity, contrast, and shadow behavior must match the source image exactly, only with increased clarity and expanded dynamic range. No relighting, no reshaping. Remove noise. Apply controlled sharpening and reconstruct high-frequency details. Eliminate compression artifacts and noise while maintaining authentic textures. No smoothing, no plastic skin, no artificial shine. Facial features must remain consistent throughout the image with coherent anatomy and clean, stable edges. Negative constraints: no distortion, no facial shifts, no addition or subtraction of anatomy, no changes to hands, no shape changes, no perspective shifts, no text or graphics, no hallucinated details, no stylized rendering. The final result should look like a photorealistic scale-up that matches the reference exactly, only clearer, sharper, and higher resolution.`,
  featured: false,
  tags: ["Upscale", "Restoration", "Photorealistic", "4K"]
},
{
  id: 22,
  title: "Calendar Month Festive Portrait Collage",
  category: "Birthday",
  description: "Soft studio backdrop with a multi-pose side collage, traditional festive attire, and a clean calendar grid with a highlighted date.",
  thumbnail: "assets/prompts/24.jpg",
  referenceImage: "assets/prompts/24.jpg",
  prompt: `A clean, celebratory birthday poster design on a soft light-grey gradient background with subtle confetti sparkles[cite: 15]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes[cite: 15]. On the left side, a three-quarter portrait of the subject wearing ornate traditional festive attire and jewelry blends softly into the background at the waist[cite: 15]. On the right side, a staggered vertical column of three white-bordered rectangular photo frames displays different candid poses and distances of the exact same subject[cite: 15]. Below the main portrait, stylish black cursive script reads "september" accented with small golden confetti specks, above a clean calendar grid with day headers "S M T W T F S", numbered dates, and a red heart highlighting a special birthday date[cite: 15]. Crisp photographic clarity, soft studio lighting, absolute face consistency[cite: 15].`,
  featured: false,
  tags: ["Birthday", "Calendar", "Festive", "Collage"]
},
{
  id: 23,
  title: "Ride-On Car Vertical Strip Birthday Collage",
  category: "Birthday",
  description: "Clean white backdrop with vertical monochrome photo strips, a vibrant red ride-on car centerpiece, and bold stacked birthday typography.",
  thumbnail: "assets/prompts/25.jpg",
  referenceImage: "assets/prompts/25.jpg",
  prompt: `A clean, celebratory birthday poster design on a solid white background with soft bottom edge fading[cite: 14]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes[cite: 14]. Behind the central figure, vertical rectangular monochrome (black-and-white) photo strips of staggered heights display multiple candid portraits and joyful expressions of the exact same subject[cite: 14]. In the center foreground, a full-color portrait of the subject sitting inside a bright red ride-on toy SUV with glowing headlights[cite: 14]. Below the car, bold tall black condensed sans-serif typography reads "BIRTHDAY" with a warm gold-brown banner label reading "HAPPY" overlapping the center, followed by spaced uppercase text "[YOUR NAME]" and a date line featuring a small calendar icon and "[DATE]"[cite: 14]. Crisp studio clarity, balanced editorial layout, absolute face consistency[cite: 14].`,
  featured: false,
  tags: ["Birthday", "Collage", "Celebration", "Studio"]
},
{
  id: 24,
  title: "Neon Rim-Lit Digital Vector Portrait",
  category: "Digital Art",
  description: "Pitch-black background with smooth semi-realistic digital vector shading, vibrant red rim lighting, and crisp cobalt-blue attire.",
  thumbnail: "assets/prompts/26.jpg",
  referenceImage: "assets/prompts/26.jpg",
  prompt: `A sleek, high-contrast digital vector illustration portrait on a solid pitch-black background[cite: 15]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, expression, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. Rendered in a smooth, semi-realistic digital painting and vector art style with clean cell-shaded skin tones, crisp line definition, and subtle dark shadow gradients blending the lower torso seamlessly into the black background[cite: 15]. A dramatic, vibrant crimson-red rim light highlights the edges of the subject's hair, shoulder, and collar[cite: 15]. The subject wears a rich royal-blue button-down collared shirt with crisp white buttons and soft painterly folds[cite: 15]. Sharp digital brushwork, dramatic contrast, absolute face consistency.`,
  featured: false,
  tags: ["Digital Art", "Vector Portrait", "Neon Rim Light", "Dark Aesthetic"]
},
{
  id: 25,
  title: "Floral Triptych Traditional Birthday Poster",
  category: "Birthday",
  description: "Soft grey gradient backdrop with a three-column monochrome portrait collage, vibrant blooming florals, and clean celebratory typography.",
  thumbnail: "assets/prompts/27.jpg",
  referenceImage: "assets/prompts/27.jpg",
  prompt: `A clean, celebratory birthday poster design on a soft pale-grey gradient background accented with lush blooming pink, orange, and deep red flowers and foliage[cite: 16]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. Across the upper background, three vertical rectangular monochrome (black-and-white) portrait panels display different candid poses and expressions of the exact same subject in traditional ethnic attire[cite: 16]. In the lower-center foreground, a full-color three-quarter portrait of the subject wearing an ornate orange and green traditional sari with an embroidered border stands amidst the floral arrangement[cite: 16]. Below the portrait, clean serif typography displays the recipient name "[RECIPIENT NAME]" with a small capital first letter and smaller uppercase rest, followed by centered subtitle text reading "May your birthday be as unforgettable as you are every day" and a sender line reading "BEST WISHES FROM [SENDER NAME]" at the bottom[cite: 16]. Soft studio lighting, refined editorial layout, absolute face consistency.`,
  featured: false,
  tags: ["Birthday", "Traditional", "Floral", "Collage"]
},
{
  id: 26,
  title: "Cinematic Impasto Oil Portrait",
  category: "Digital Art",
  description: "Rich textured oil painting on canvas with bold impasto brushstrokes, warm expressive highlights, and vibrant royal-blue hoodie styling.",
  thumbnail: "assets/prompts/28.jpg",
  referenceImage: "assets/prompts/28.jpg",
  prompt: `A cinematic fine-art oil painting portrait on textured canvas against a muted, softly blended slate-grey and forest-green painterly background[cite: 14]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. Rendered in a rich impasto oil painting style with thick visible brushstrokes, palette-knife texture, subtle canvas weave, and warm golden highlights across the forehead, cheeks, and nose[cite: 14]. The subject is framed from the chest up with a warm, genuine smile, wearing a vibrant cobalt-blue hooded sweatshirt with drawstrings painted in bold expressive strokes[cite: 14]. Natural gallery lighting, tactile oil paint depth, absolute face consistency.`,
  featured: false,
  tags: ["Oil Painting", "Impasto", "Fine Art", "Portrait"]
},
  {
  id: 27,
  title: "Ink-Splash Portrait Traditional Poster",
  category: "Editorial Portrait",
  description: "Light background with monochrome ink-splatter portrait overlay, rustic wooden plank base, and rich magenta ethnic attire.",
  thumbnail: "assets/prompts/29.jpg",
  referenceImage: "assets/prompts/29.jpg",
  prompt: `An artistic editorial portrait poster on a clean light off-white background accented with grey, charcoal, and deep magenta watercolor and ink splatters with subtle drips[cite: 15]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. In the upper background, a large monochrome (black-and-white) close-up portrait of the exact same subject wearing ornate hanging earrings blends seamlessly into the ink-splash backdrop[cite: 15]. In the lower foreground, a full-length portrait of the subject stands on a rustic weathered wooden plank surface, wearing a rich magenta-plum embroidered traditional ethnic suit with matching dupatta, patterned trousers, statement earrings, and sandals, with hands clasped gently in front[cite: 15]. Natural studio lighting, clean editorial composition, absolute face consistency.`,
  featured: false,
  tags: ["Editorial", "Traditional", "Ink Splash", "Portrait"]
},
{
  id: 28,
  title: "Grid Collage Milestone Birthday Poster",
  category: "Birthday",
  description: "Clean white top banner with brush script lettering, multi-panel monochrome memory grid, and joyful full-color foreground portrait.",
  thumbnail: "assets/prompts/30.jpg",
  referenceImage: "assets/prompts/30.jpg",
  prompt: `A clean, joyful birthday poster design on a crisp white upper banner transitioning into a multi-panel collage layout[cite: 16]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. At the top on a solid white background, flowing black brush script typography reads "Happy Birthday" accented with a textured dark red heart icon on the right[cite: 16]. Below the header, a collage of rectangular monochrome (black-and-white) candid frames shows different playful moments and poses of the exact same subject[cite: 16]. In the center foreground, a vibrant full-color portrait of the subject with a big joyful smile wears a striped top, dark denim overalls, and accessories, sitting in front of the collage[cite: 16]. Soft natural lighting, clean graphic framing, absolute face consistency[cite: 16].`,
  featured: false,
  tags: ["Birthday", "Collage", "Celebration", "Portrait"]
},
{
  id: 29,
  title: "Brush-Stroke Cinematic Birthday Poster",
  category: "Birthday",
  description: "Distressed off-white backdrop with bold red brush strokes, layered monochrome and aviator portraits, and dynamic angled typography.",
  thumbnail: "assets/prompts/31.jpg",
  referenceImage: "assets/prompts/31.jpg",
  prompt: `A dynamic, cinematic birthday poster design on a textured off-white background accented with bold crimson-red diagonal brushstrokes and subtle grunge edges. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. In the upper background, a large portrait of the exact same subject wearing dark aviator sunglasses and a white shirt is layered over two softer monochrome side portraits showing different angles and expressions. In the lower foreground, a full-length walking portrait of the subject wears a plaid button-down shirt, blue jeans, and white sneakers with a warm glow behind the shoulders. At the bottom right, bold angled red condensed uppercase typography reads "HAPPY BIRTHDAY" above delicate black cursive script reading "Stay Happy". Dramatic poster composition, rich contrast, absolute face consistency.`,
  featured: false,
  tags: ["Birthday", "Cinematic", "Brush Stroke", "Portrait"]
},
{
  id: 30,
  title: "Golden Sunburst Pre-Wedding Couple Composite",
  category: "Couple & Pre-Wedding",
  description: "Textured parchment backdrop with a glowing golden circle frame, layered romantic couple portraits, city skyline silhouette, and flowing black gown sweep.",
  thumbnail: "assets/prompts/32.jpg",
  referenceImage: "assets/prompts/32.jpg",
  prompt: `A romantic pre-wedding couple poster on a textured beige parchment background with a white-bordered teal rectangle and a glowing golden-orange circular sun frame behind the upper portrait. ABSOLUTE REQUIREMENT: The faces, exact facial features, bone structures, eyes, noses, smiles, hair, and identities of both subjects from the provided reference photos must be strictly preserved without any alterations or generic AI face changes. In the upper center, a close-up side-profile portrait of the couple in formal black attire—the man in a suit gently kissing the woman's forehead while she wears a crystal hairpiece and black evening dress. In the lower foreground, a full-length portrait of the exact same couple embracing joyfully against a faded teal city skyline, with the woman's dramatic flowing black gown sweeping across the bottom frame. STRICT NEGATIVE CONSTRAINT: Completely text-free, no titles, no quotes, no watermarks, no logos, and no typography anywhere in the image. Warm cinematic rim lighting, editorial composite finish, absolute face consistency.`,
  featured: false,
  tags: ["Couple", "Pre-Wedding", "Romantic", "Editorial"]
},
{
  id: 31,
  title: "Tilted Polaroid Grid Birthday Collage",
  category: "Birthday",
  description: "Smooth sky-blue radial gradient backdrop with angled black-bordered photo frames, subtle floor reflection, and bold yellow-and-white birthday typography.",
  thumbnail: "assets/prompts/33.jpg",
  referenceImage: "assets/prompts/33.jpg",
  prompt: `A vibrant, modern birthday poster design on a smooth sky-blue radial gradient background with a soft floor reflection at the bottom. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. In the upper background, a cluster of five tilted, black-bordered rectangular photo frames with soft drop shadows displays candid outdoor portraits of the exact same subject in different poses and outfits. In the right-center foreground, a full-length portrait of the subject stands casually wearing a royal-blue button-down shirt with rolled sleeves, crisp white loose-fit trousers, a wristwatch, and brown sandals, casting a faint glossy reflection underneath. At the bottom left, clean white inline serif typography reads "HAPPY" above bold golden-yellow sans-serif lettering reading "Birthday", followed by centered white uppercase subtitle text reading "WISH YOU A MANY HAPPY... RETURNS OF THE DAY...". Crisp daylight clarity, clean graphic framing, absolute face consistency.`,
  featured: false,
  tags: ["Birthday", "Collage", "Polaroid Grid", "Modern"]
},
{
  id: 32,
  title: "Sunlit Monochrome & Traditional Sari Portrait Poster",
  category: "Editorial Portrait",
  description: "Soft white lower foreground with a warm sunlit monochrome backdrop portrait, jagged torn-edge transition, and vibrant teal-and-maroon traditional sari.",
  thumbnail: "assets/prompts/35.jpg",
  referenceImage: "assets/prompts/35.jpg",
  prompt: `An artistic portrait poster blending a warm sunlit monochrome background with a clean white lower foreground separated by a jagged torn-paper edge and soft ground shadow. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. In the upper background, a large, softly blurred monochrome (black-and-white) portrait of the exact same subject wearing traditional jhumka earrings, a small bindi, and half-pinned long hair is illuminated by a warm golden-orange sun flare on the upper right. In the center foreground, a full-length portrait of the subject stands with one hand near the cheek and green bangles, wearing a vibrant teal-blue and maroon traditional sari with gold zari border details. On the lower left, clean black cursive signature script reads "[NAME]", and on the lower right, stacked mixed script and bold uppercase text reads "You are what i need in MY LIFE" accented with small red hearts. Soft natural lighting, clean editorial composition, absolute face consistency[cite: 15].`,
  featured: false,
  tags: ["Editorial", "Traditional", "Monochrome", "Portrait"]
},
{
  id: 33,
  title: "Sunlit Street-Style Double-Exposure Portrait",
  category: "Editorial Portrait",
  description: "Softly blurred urban street backdrop with warm golden sun flare, oversized monochrome portrait overlay, and crisp full-length walking foreground.",
  thumbnail: "assets/prompts/36.jpg",
  referenceImage: "assets/prompts/36.jpg",
  prompt: `A cinematic street-style double-exposure portrait against a softly blurred urban architectural background bathed in a warm golden-hour sun flare on the left edge[cite: 16]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. In the upper background, a large monochrome (black-and-white) close-up portrait of the exact same subject wearing dark wayfarer sunglasses and a crisp white collared shirt fades smoothly at the chest into the sunlit street scene[cite: 16]. In the lower-center foreground, a sharp, full-length color portrait of the subject walking forward casually wearing dark sunglasses, a white button-down shirt with rolled sleeves, slim black trousers, and white sneakers[cite: 16]. STRICT NEGATIVE CONSTRAINT: Completely text-free, no titles, no quotes, no watermarks, no logos, and no typography anywhere in the image. Natural shallow depth of field, golden backlight glow, editorial street photography aesthetic, absolute face consistency.`,
  featured: false,
  tags: ["Editorial", "Double Exposure", "Street Style", "Portrait"]
},
{
  id: 34,
  title: "Royal Blue Sari & Tilted Frame Birthday Collage",
  category: "Birthday",
  description: "Crisp white backdrop with fluttering blue butterflies, a three-panel tilted photo stack mixing color and monochrome, and elegant navy script typography.",
  thumbnail: "assets/prompts/37.jpg",
  referenceImage: "assets/prompts/37.jpg",
  prompt: `A clean, celebratory birthday poster design on a crisp solid white background accented with delicate blue monarch butterflies and dotted flight trails[cite: 17]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. On the left side, a three-quarter seated portrait of the subject wearing a rich royal-blue traditional sari with intricate silver-gold floral embroidery, matching puff-sleeve blouse, gold jhumka earrings, choker necklace, and bangles, resting her chin gently on her hand[cite: 17]. On the right side, a vertical stack of three slightly tilted, rounded white-bordered photo frames with soft drop shadows displays close-up outdoor portraits of the exact same subject—the top and bottom frames in warm natural color and the middle frame in classic black-and-white[cite: 17]. At the bottom right, flowing dark navy-blue cursive script reads "Happy Birthday" accented with small hearts, above clean serif subtitle text reading "Wishing you a day as beautiful as you are." and an ornamental heart flourish[cite: 17]. Crisp studio clarity, balanced editorial layout, absolute face consistency.`,
  featured: false,
  tags: ["Birthday", "Traditional", "Collage", "Elegant"]
},
{
  id: 35,
  title: "Editorial Frame Grid & Ivory Sari Birthday Collage",
  category: "Birthday",
  description: "Clean off-white editorial layout with dot matrices, corner brackets, four monochrome side frames, and a radiant ivory-and-gold sari portrait.",
  thumbnail: "assets/prompts/38.jpg",
  referenceImage: "assets/prompts/38.jpg",
  prompt: `A clean, celebratory editorial birthday poster layout on a light off-white background accented with subtle corner bracket lines, small dot grids, plus/cross marks, and warm amber-orange circular accents. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, smile, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. In the center foreground, a large white-bordered rectangular portrait shows the subject wearing an ornate cream-ivory and gold embroidered traditional sari with matching blouse and earrings, smiling warmly with wavy hair. Flanking the central frame are four white-bordered monochrome (black-and-white) portrait panels—two on the left and two on the right—displaying side profiles, downward glances, and candid smiles of the exact same subject. STRICT NEGATIVE CONSTRAINT: Completely text-free, no titles, no names, no quotes, no watermarks, no logos, and no typography anywhere in the image. Crisp studio lighting, clean graphic grid framing, absolute face consistency[cite: 14].`,
  featured: false,
  tags: ["Birthday", "Traditional", "Collage", "Editorial"]
},
{
  id: 36,
  title: "Smoky Splatter & Wooden Platform Triple Portrait",
  category: "Editorial Portrait",
  description: "Cool grey backdrop with white paint splatters, billowing smoke, wooden platform base, and triple layered portraits.",
  thumbnail: "assets/prompts/39.jpg",
  referenceImage: "assets/prompts/39.jpg",
  prompt: `An editorial triple-portrait composite on a cool grey gradient background with dynamic white paint splatters, swirling smoke, and subtle embers. ABSOLUTE REQUIREMENT: Strictly preserve the exact facial features, bone structure, eyes, nose, expression, hair, and identity of the subject from the reference photo without alterations. In the upper background, two large overlapping close-up portraits of the subject in a dark navy t-shirt blend into the white splatters—the left wearing black sunglasses in three-quarter profile, and the right looking forward. In the lower foreground, a full-length portrait stands barefoot on a weathered wooden plank platform surrounded by mist, wearing a plain solid dark navy t-shirt (no text on shirt) and blue cargo jeans with hands in pockets. STRICT NEGATIVE CONSTRAINT: Completely text-free, no shirt lettering, no watermarks, no logos, and no typography anywhere. Crisp studio lighting, cinematic composite finish, absolute face consistency.`,
  featured: false,
  tags: ["Editorial", "Composite", "Portrait", "Smoke Effect"]
},
{
  id: 37,
  title: "Joyful Monochrome Double-Exposure Studio Portrait",
  category: "Editorial Portrait",
  description: "Softly blurred monochrome backdrop portrait paired with a crisp, joyful seated foreground portrait in clean monochrome-and-white casual styling.",
  thumbnail: "assets/prompts/40.jpg",
  referenceImage: "assets/prompts/40.jpg",
  prompt: `A clean, heartwarming double-exposure studio portrait blending a softly blurred black-and-white background portrait with a sharp full-color foreground subject seated on a dark studio floor[cite: 16]. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, joyful laughing expression, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. Filling the upper background, a large, softly faded monochrome (black-and-white) close-up portrait of the exact same subject looking upward with a wide, joyful open-mouthed laugh blends smoothly at the shoulders into the backdrop[cite: 16]. In the lower-center foreground, a crisp full-color portrait of the subject sits cross-legged on the floor wearing a plain solid white crew-neck t-shirt, dark charcoal jeans, and clean white sneakers, looking upward with the same radiant smile[cite: 16]. STRICT NEGATIVE CONSTRAINT: Completely text-free, no watermarks, no logos, and no typography anywhere in the image. Soft studio lighting, shallow depth of field, natural skin tones, absolute face consistency.`,
  featured: false,
  tags: ["Editorial", "Double Exposure", "Portrait", "Monochrome"]
},
{
  id: 38,
  title: "Torn-Paper Kraft Scrapbook Milestone Collage",
  category: "Birthday",
  description: "Warm textured kraft-paper backdrop with rough torn-edge cutouts revealing monochrome portraits, paired with a joyful full-color walking foreground portrait.",
  thumbnail: "assets/prompts/41.jpg",
  referenceImage: "assets/prompts/41.jpg",
  prompt: `A warm, tactile scrapbook-style portrait collage on a textured beige kraft-paper background featuring realistic rough torn-paper edges and subtle drop shadows. ABSOLUTE REQUIREMENT: The face, exact facial features, bone structure, eyes, nose, joyful laughing expression, hair, and identity of the subject from the provided reference photo must be strictly preserved without any alterations or generic AI face changes. Through two irregular torn-paper cutouts—one in the upper right and a wide horizontal strip across the middle—three candid monochrome (black-and-white) close-up portraits of the exact same subject laughing and smiling are revealed underneath. In the center foreground, stepping forward onto the warm paper surface with natural ground shadows, is a crisp full-color portrait of the subject wearing a mustard-yellow rolled-sleeve linen shirt, beige shorts, and white velcro sneakers with a bright, joyful expression. STRICT NEGATIVE CONSTRAINT: Completely text-free, no titles, no numbers, no quotes, no watermarks, no logos, and no typography anywhere in the image. Warm golden natural lighting, realistic paper grain and torn fiber texture, absolute face consistency.`,
  featured: false,
  tags: ["Birthday", "Scrapbook", "Torn Paper", "Collage"]
}






];

// Helper to get all categories
const CATEGORIES = [
  "All",
  "Wedding",
  "Portrait",
  "Couple",
  "Birthday",
  "Baby Photography",
  "Traditional",
  "Royal",
  "Cinematic",
  "Restoration",
  "Upscaling & Restoration",
  "Passport",
  "Festival",
  "Editorial Portrait",
  "Other"
];

// Attach to window for global access and export for ES modules
if (typeof window !== "undefined") {
  window.prompts = prompts;
  window.CATEGORIES = CATEGORIES;
}

export { prompts, CATEGORIES };
export default prompts;
