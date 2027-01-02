/* Junimo Pet — a pixel Junimo from Stardew Valley that lives in the corner of
   the DSH Web UI. It calls you when a session is waiting for an approval /
   permission, and when a reply has just finished.

   The sprite is the game's own 16x16 Junimo (4 frames, drawn as SVG rects) and
   the voice is the game's own junimoMeep1 clip, decoded from
   the XACT wave bank and embedded as WAV data URIs. Nothing is fetched. */
window.__ModuleLoader__.load({
  id: '@local/dsh-junimo-pet',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /* The overlay slot's container can sit inside a clipped / transformed
       subtree, so the pet is portalled to its own fixed layer on <body>. */
    let ReactDOM = null;
    try {
      ReactDOM = require('react-dom');
    } catch (error) {
      ReactDOM = null;
    }

    function PetOverlay({ children }) {
      const [host, setHost] = React.useState(null);
      const canPortal = !!(ReactDOM && typeof ReactDOM.createPortal === 'function');
      React.useEffect(() => {
        if (!canPortal) return undefined;
        const element = document.createElement('div');
        element.setAttribute('data-dsh-junimo-pet-overlay', '');
        element.style.cssText =
          'position:fixed;left:0;top:0;width:0;height:0;overflow:visible;z-index:2147483000;pointer-events:none';
        document.body.appendChild(element);
        setHost(element);
        return () => {
          element.remove();
        };
      }, [canPortal]);
      if (!canPortal) return children;
      return host ? ReactDOM.createPortal(children, host) : null;
    }

    /* ------------------------------------------------------------------ *
     * 1. Sprite: the authentic Stardew Valley Junimo, 16x16, 4 frames
     *    (extracted from the game's own Characters/Junimo sprite sheet)
     * ------------------------------------------------------------------ */
    /* The game's own Junimo sheet, unpacked from
       Content/Characters/Junimo.xnb (a 128x128 atlas whose first row is the
       8-frame hop cycle a Junimo bounces through). The art is a grey mask that
       the game tints, so one set of pixels gives every colour: N outline,
       L body, M shade, W eye white, p blush. */

    /* The mask is tinted per colour, the same way the game colours its
       Junimos — the shading comes from the sheet, only the hue moves. */
    const COLORS = [
      { id: 'green', name: '绿', o: '#043d0f', b: '#47cb1b', d: '#32861c' },
      { id: 'yellow', name: '黄', o: '#3d3c05', b: '#cbc81b', d: '#83861c' },
      { id: 'orange', name: '橙', o: '#3d2205', b: '#cb761b', d: '#86571c' },
      { id: 'red', name: '红', o: '#3d0805', b: '#cb241b', d: '#86261c' },
      { id: 'pink', name: '粉', o: '#3d0517', b: '#cb1b53', d: '#861c39' },
      { id: 'purple', name: '紫', o: '#3a053d', b: '#c21bcb', d: '#851c86' },
      { id: 'blue', name: '蓝', o: '#11053d', b: '#411bcb', d: '#371c86' },
      { id: 'teal', name: '青', o: '#05283d', b: '#1b88cb', d: '#1c5986' },
    ];

    const EYE = '#ffffff';
    const BLUSH = '#f7cfd9';

    const PALETTE_OF = {};
    COLORS.forEach((c) => {
      PALETTE_OF[c.id] = { N: c.o, L: c.b, M: c.d, W: EYE, p: BLUSH };
    });

    /* The game's own atlas, transcribed: keys N outline, L body, M shade,
       W eye, p blush, plus the star colours y/Y/o/r. 95ms per frame. */
    const SHEET = {
      stretch: [
        [
          '................',
          '........L.......',
          '........N.......',
          '.N...NNNNNN...N.',
          'N...NWWLNWWN...N',
          'N..NWLMNNMLWN..N',
          'N.NMWLMMMMLWMN.N',
          '.NNMLWWWWWWLMNN.',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLN..',
          '..NLMMLLLLMMLN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLMMLLLLN..',
          '...NLLLMMLLLN...',
          '....NNNNNNNN....',
          '...NN......NN...',
        ],
        [
          '........L.......',
          '........N.......',
          '..N..NNNNNN..N..',
          '.N..NWWLNWWN..N.',
          'N..NWLMNNMLWN..N',
          'N.NMWWWWWWWWMN.N',
          '.NNMLLLLLLLLMNN.',
          '..NLLLLLLLLLLN..',
          '..NLMMLLLLMMLN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLMMLLLLN..',
          '..NLLLLMMLLLLN..',
          '...NLLLLLLLLN...',
          '....NNNNNNNN....',
          '....N......N....',
          '...N........N...',
        ],
        [
          '................',
          '................',
          '........L.......',
          '........N.......',
          'N....NNNNNN....N',
          'N...NWWLNWWN...N',
          'N..NWLMMNMLWN..N',
          'N.NMWLMNNMLWMN.N',
          '.NNMLWLMMLWLMNN.',
          '..NLLLWWWWLLLN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLN..',
          '..NLMMLLLLMMLN..',
          '..NLLLLLLLLLLN..',
          '...NLLLMMLLLN...',
          '...NNNNNNNNNN...',
        ],
      ],
      hop: [
        /* 0 */ [
          '................',
          '........L.......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          'N.NLLLLLLLLLLN.N',
          '.NNLLLLLLLLLLNN.',
          '..NLLNLLLLNLLN..',
          '..NMpWLLLLWpMN..',
          '...NMLLLLLLMN...',
          '....NNNNNNNN....',
          '...NN......NN...',
        ],
        /* 1 */ [
          '................',
          '................',
          '.........L......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          'N.NLLLLLLLLLLN.N',
          '.NNLLLLLLLLLLNN.',
          '..NLLLLLLLLLLN..',
          '..NMLNLLLLNLMN..',
          '...NpWLLLLWpN...',
          '...NNNNNNNNNN...',
        ],
        /* 2 */ [
          '................',
          '................',
          '................',
          '........L.......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          'N.NLLLLLLLLLLN.N',
          'NNMLLLLLLLLLLMNN',
          '.NMLLNLLLLNLLMN.',
          '.NMLpWLLLLWpLMN.',
          '..NLLLLLLLLLLN..',
          '...NNNNNNNNNN...',
        ],
        /* 3 */ [
          '................',
          '.........L......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLN..',
          'NNNLLLLLLLLLLNNN',
          '..NLLNLLLLNLLN..',
          '..NMpWLLLLWpMN..',
          '...NMLLLLLLMN...',
          '....NNNNNNNN....',
          '...NN......NN...',
        ],
        /* 4 */ [
          '................',
          '.........NL.....',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '...NWLMMMMLWN...',
          '..NMLWWWWWWLMN..',
          '..NMLLLLLLLLMN..',
          '..NLLLLLLLLLLN..',
          '.NNLLNLLLLNLLNN.',
          'N.NMpWLLLLWpMN.N',
          '...NLLLLLLLLN...',
          '...NMLLLLLLMN...',
          '....NNNNNNNN....',
          '....N......N....',
          '...N........N...',
        ],
        /* 5 */ [
          '................',
          '.....NNNNNNL....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '...NWLMMMMLWN...',
          '...NLWWWWWWLN...',
          '..NMLLLLLLLLMN..',
          '..NMLLLLLLLLMN..',
          '.NNMLNLLLLNLMNN.',
          'N.NMpWLLLLWpMN.N',
          '...NLLLLLLLLN...',
          '...NMLLLLLLMN...',
          '....NMLLLLMN....',
          '....NNNNNNNN....',
          '...NN......NN...',
          '................',
        ],
        /* 6 */ [
          '.........NL.....',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '...NWLMMMMLWN...',
          '..NMLWWWWWWLMN..',
          '..NMLLLLLLLLMN..',
          '..NLLLLLLLLLLN..',
          'NNNLLLLLLLLLLNNN',
          '..NMLNLLLLNLMN..',
          '...NpWLLLLWpN...',
          '...NMLLLLLLMN...',
          '....NNNNNNNN....',
          '...NN......NN...',
          '................',
          '................',
        ],
        /* 7 */ [
          '.........L......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          'N.NLLLLLLLLLLN.N',
          '.NNLLLLLLLLLLNN.',
          '..NLLNLLLLNLLN..',
          '..NMpWLLLLWpMN..',
          '...NMLLLLLLMN...',
          '....NNNNNNNN....',
          '....N......N....',
          '...N........N...',
        ],
      ],
      /* 站定帧：正面、手脚都收起来，只在静止时用，不参与 hop 循环 */
      still: [
        [
          '................',
          '................',
          '........L.......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLN..',
          '..NLLNLLLLNLLN..',
          '..NMpWLLLLWpMN..',
          '...NLLLLLLLLN...',
          '...NNNNNNNNNN...',
        ],
      ],
      backhop: [
        /* 32 */ [
          '................',
          '........L.......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NMLLLLLLLLLN..',
          'N.NMLLLLLLLLLN.N',
          '.NNMLLLLLLLLLNN.',
          '..NMMLLLLLLLLN..',
          '..NMMMLLLLLLMN..',
          '...NMMMMMMMMN...',
          '....NNNNNNNN....',
          '...NN......NN...',
        ],
        /* 33 */ [
          '................',
          '................',
          '.........L......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NMLLLLLLLLLN..',
          'N.NMLLLLLLLLLN.N',
          '.NNMLLLLLLLLLNN.',
          '..NMMLLLLLLLLN..',
          '..NMMMLLLLLLMN..',
          '...NMMMMMMMMN...',
          '...NNNNNNNNNN...',
        ],
        /* 34 */ [
          '................',
          '................',
          '................',
          '........L.......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          'N.NMLLLLLLLLLN.N',
          'NNMMLLLLLLLLLMNN',
          '.NMMLLLLLLLLLMN.',
          '.NMMMLLLLLLLMMN.',
          '..NMMMMMMMMMMN..',
          '...NNNNNNNNNN...',
        ],
        /* 35 */ [
          '................',
          '.........L......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NMLLLLLLLLLN..',
          '..NMLLLLLLLLLN..',
          'NNNMLLLLLLLLLNNN',
          '..NMLLLLLLLLLN..',
          '..NMMLLLLLLLMN..',
          '...NMMMMMMMMN...',
          '....NNNNNNNN....',
          '...NN......NN...',
        ],
        /* 36 */ [
          '................',
          '.........NL.....',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '...NWLMMMMLWN...',
          '..NMLWWWWWWLMN..',
          '..NMLLLLLLLLMN..',
          '..NMLLLLLLLLLN..',
          '.NNMLLLLLLLLLNN.',
          'N.NMMLLLLLLLMN.N',
          '...NMMLLLLLLN...',
          '...NMMMMMMMMN...',
          '....NNNNNNNN....',
          '....N......N....',
          '...N........N...',
        ],
        /* 37 */ [
          '................',
          '.....NNNNNNL....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '...NWLMMMMLWN...',
          '...NLWWWWWWLN...',
          '..NMLLLLLLLLMN..',
          '..NMLLLLLLLLMN..',
          '.NNMLLLLLLLLMNN.',
          'N.NMMLLLLLLLMN.N',
          '...NMLLLLLLLN...',
          '...NMMMLLLLMN...',
          '....NMMMMMMN....',
          '....NNNNNNNN....',
          '...NN......NN...',
          '................',
        ],
        /* 38 */ [
          '.........NL.....',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '...NWLMMMMLWN...',
          '..NMLWWWWWWLMN..',
          '..NMLLLLLLLLMN..',
          '..NMLLLLLLLLLN..',
          'NNNMLLLLLLLLLNNN',
          '..NMMLLLLLLLMN..',
          '...NMMLLLLLLN...',
          '...NMMMMMMMMN...',
          '....NNNNNNNN....',
          '...NN......NN...',
          '................',
          '................',
        ],
        /* 39 */ [
          '.........L......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NMLLLLLLLLLN..',
          'N.NMLLLLLLLLLN.N',
          '.NNMLLLLLLLLLNN.',
          '..NMMLLLLLLLLN..',
          '..NMMMLLLLLLMN..',
          '...NMMMMMMMMN...',
          '....NNNNNNNN....',
          '....N......N....',
          '...N........N...',
        ],
      ],
      right: [
        /* 16 */ [
          '................',
          '.........L......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLNLLLNLN..',
          '..NLLLMNLLLWLN..',
          '..NLLLMNLLLLLN..',
          '..NMLLLLLLpLLN..',
          '...NMLLLLLLNN...',
          '....NNNNNNNN....',
          '.......NN.......',
        ],
        /* 17 */ [
          '................',
          '................',
          '.........L......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLNLLLNLN..',
          '..NLLLMNLLLWLN..',
          '..NLLLMNLLLLLN..',
          '..NMLLLLLLpLLN..',
          '...NMLLLLLLNN...',
          '....NNNNNNNN....',
        ],
        /* 18 */ [
          '................',
          '................',
          '................',
          '........L.......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLNLLLLLN..',
          '.NMLLLMNLLLNLLN.',
          '.NMLLLMNLLLWLLN.',
          '.NMMLLLLLLpLLLN.',
          '..NMMLLLLLLLNN..',
          '...NNNNNNNNNN...',
        ],
        /* 19 */ [
          '................',
          '........L.......',
          '........N.......',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLNLLLNLN..',
          '..NLLLMNLLLWLN..',
          '..NLLLMNLLLLLN..',
          '..NMLLLLLLpLLN..',
          '...NMLLLLLLNN...',
          '....NNNNNNNN....',
          '.......NN.......',
        ],
        /* 20 */ [
          '................',
          '.......L........',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLNLN..',
          '..NLLLLNLLLWLN..',
          '..NLLLMNLLLLLN..',
          '..NMLLLLLLpLLN..',
          '...NMLLLLLLNN...',
          '....NNNNNNNN....',
          '.......N........',
          '........N.......',
        ],
        /* 21 */ [
          '................',
          '.....NLNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLNLN..',
          '..NLLLLNLLLWLN..',
          '..NLLLMNLLLLLN..',
          '..NMLLLLLLpLLN..',
          '...NMLLLLLLNN...',
          '....NNNNNNNN....',
          '.......NN.......',
          '................',
          '................',
        ],
        /* 22 */ [
          '.......L........',
          '.....NNNNNN.....',
          '....NWWLNWWN....',
          '...NWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLNLLLNLN..',
          '..NLLLMNLLLWLN..',
          '..NLLLMNLLLLLN..',
          '..NMLLLLLLpLLN..',
          '...NMLLLLLLNN...',
          '....NNNNNNNN....',
          '.......NN.......',
          '................',
          '................',
        ],
      ],
      wave: [
        /* 28 */ [
          '................',
          '.........L......',
          '...N....N.......',
          '..N..NNNNNN.....',
          '..N.NWWLNWWN....',
          '..NNWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLNN.',
          '..NLLNLLLLNLLN.N',
          '..NMpWLLLLWpMN..',
          '...NMLLLLLLMN...',
          '....NNNNNNNN....',
          '...NN......NN...',
        ],
        /* 29 */ [
          '................',
          '................',
          '..N......L......',
          '..N.....N.......',
          '..N..NNNNNN.....',
          '..N.NWWLNWWN....',
          '..NNWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLNNN',
          '..NLLNLLLLNLLN..',
          '..NMpWLLLLWpMN..',
          '...NMLLLLLLMN...',
          '....NNNNNNNN....',
        ],
        /* 30 */ [
          '................',
          '.........L......',
          'N.......N.......',
          '.N...NNNNNN.....',
          '.N..NWWLNWWN....',
          '..NNWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLNN.',
          '..NLLNLLLLNLLN.N',
          '..NMpWLLLLWpMN..',
          '...NMLLLLLLMN...',
          '....NNNNNNNN....',
          '...NN......NN...',
        ],
        /* 31 */ [
          '..N......L......',
          '..N.....N.......',
          '..N..NNNNNN.....',
          '..N.NWWLNWWN....',
          '..NNWLMNNMLWN...',
          '..NMWLMMMMLWMN..',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLNN.',
          '..NLLNLLLLNLLN.N',
          '..NMpWLLLLWpMN..',
          '...NMLLLLLLMN...',
          '....NNNNNNNN....',
          '....N......N....',
          '...N........N...',
        ],
      ],
      cheer: [
        /* 44 */ [
          '................',
          '........L.......',
          '..N.....N....N..',
          '.N...NNNNNN...N.',
          '.N..NWWLNWWN..N.',
          '.N.NWLMNNMLWN.N.',
          '.NNMWLMMMMLWMNN.',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLN..',
          '..NLLNLLLLNLLN..',
          '..NLLWLLLLWLLN..',
          '..NMppLLMLppMN..',
          '...NMLLLLLLMN...',
          '....NNNNNNNN....',
          '...NN......NN...',
        ],
        /* 45 */ [
          '................',
          '..N......L......',
          '.N...NNNN.......',
          '.N..NWWLNNNN..N.',
          '.N.NWLMNNWWLN.N.',
          '.NNMWLMMMMLWN.N.',
          '..NMLWWWWLLWMNN.',
          '..NLLLLLLLLLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLNLLLLNLLN..',
          '..NLLWLLLLWLLN..',
          '..NMppLLMLLLMN..',
          '...NMLLLLLppN...',
          '....NNNMLLLN....',
          '...NN..NNNN.....',
          '..........NN....',
        ],
        /* 46 */ [
          '................',
          '........L.......',
          '..N.....N....N..',
          '.N...NNNNNN...N.',
          '.N..NWWLNWWN..N.',
          '.N.NWLMNNMLWN.N.',
          '.NNMWLMMMMLWMNN.',
          '..NMLWWWWWWLMN..',
          '..NLLLLLLLLLLN..',
          '..NLLLLLLLLLLN..',
          '..NLLNLLLLNLLN..',
          '..NLLWLLLLWLLN..',
          '..NMppLLMLppMN..',
          '...NMLLLLLLMN...',
          '....NNNNNNNN....',
          '...NN......NN...',
        ],
        /* 47 */ [
          '................',
          '......L......N..',
          '.......NNNN...N.',
          '.N..NNNNLWWN..N.',
          '.N.NLWWNNMLWN.N.',
          '.N.NWLMMMMLWMNN.',
          '.NNMWLLWWWWLMN..',
          '..NMLLLLLLLLLN..',
          '..NLLLLLLLLLLN..',
          '..NLLNLLLLNLLN..',
          '..NLLWLLLLWLLN..',
          '..NMLLLMLLppMN..',
          '...NppLLLLLMN...',
          '....NLLLMNNN....',
          '.....NNNN..NN...',
          '....NN..........',
        ],
      ],
      star: [
        /* 56 */ [
          '.......o........',
          '......oYo.......',
          '.....oyyyo......',
          '.....oYYyo......',
          '.ooooryYYroooo..',
          'ryyYYyyyYYyyyYr.',
          'oYyyYYyyyYYyyyo.',
          'orYyyYYyyyYYyro.',
          'orrryyYYyyyrrro.',
          '.orryyyYYyyrro..',
          '..ooYyyyYYyoo...',
          '..oyYYyyyYYyo...',
          '.oYyyYyyyyYYyo..',
          'oyYYyrrrryyYYyo.',
          'oyyYrrrrrryyYYo.',
          'oYyrrrooorryyYo.',
          'orrrro...orrrro.',
          'orrro.....orrro.',
          'oooo.......oooo.',
        ],
        /* 57 */ [
          '......oo........',
          '.....orYo.......',
          '.....oryyo......',
          '....oryyyo......',
          '..oorryyYooo....',
          '.oryyYyyYyyYr...',
          '.orYyYyyyYyyo...',
          '.orryyYyyYyro...',
          '.orrryYyyyrro...',
          '..orryYYyyro....',
          '...oryyYyyo.....',
          '...oryyYYyo.....',
          '..orYyyyYyyo....',
          '.oryYyyrryyyo...',
          '.oryyYyrrryYo...',
          '.orYyYrrorryo...',
          '.orrrrroorrro...',
          '.orrrro..orro...',
          '.ooooo....ooo...',
        ],
        /* 58 */ [
          '......ooo.......',
          '.....orrYo......',
          '.....oryyo......',
          '.....oryyo......',
          '....orrYyoo.....',
          '...oYyyYyyYo....',
          '...oyYyYyyYo....',
          '...orryyYyyo....',
          '...orrryYyro....',
          '....orryYyro....',
          '....orryyYo.....',
          '....oryyyYo.....',
          '...orrYyyYyo....',
          '...oryYrryyo....',
          '...oryyrryYo....',
          '...orrrorrro....',
          '...orrrorrro....',
          '...orrrorrro....',
          '...oooo.oooo....',
        ],
        /* 59 */ [
          '......ooo.......',
          '.....orrro......',
          '.....orrro......',
          '.....orrro......',
          '.....orrro......',
          '.....oyyyo......',
          '.....oyyYo......',
          '.....oYYYo......',
          '.....orrro......',
          '.....orrro......',
          '.....orrro......',
          '.....oyyyo......',
          '.....oyyYo......',
          '.....oYYYo......',
          '.....orrro......',
          '.....orrro......',
          '.....orrro......',
          '.....orrro......',
          '.....ooooo......',
        ],
        /* 60 */ [
          '......ooo.......',
          '.....oYrro......',
          '.....oyyro......',
          '.....oyyro......',
          '....ooYyrro.....',
          '...oYyYyyyYo....',
          '...oYyyYyYyo....',
          '...oyYyYyrro....',
          '...orYyyrrro....',
          '...orYyyrro.....',
          '....oyYyrro.....',
          '....oyYyyro.....',
          '...oyyYyYrro....',
          '...oyyrrYyro....',
          '...oYyrryyro....',
          '...orrrorrro....',
          '...orrrorrro....',
          '...orrrorrro....',
          '...oooo.oooo....',
        ],
        /* 61 */ [
          '.......oo.......',
          '......oYro......',
          '.....oyyro......',
          '.....oyyyro.....',
          '...oooyyYrroo...',
          '..rYyYyyYyyyro..',
          '..oyyYyyyYyYro..',
          '..oryyYyyYyrro..',
          '..orryYyyyrrro..',
          '...oryyYyyrro...',
          '....oyyYyyro....',
          '....oyyyYyro....',
          '...oYyyyYyyro...',
          '..oyYyrryYyyro..',
          '..oYyrrryYyYro..',
          '..oyrrorryYYro..',
          '..orrroorrrrro..',
          '..orro..orrrro..',
          '..ooo....ooooo..',
        ],
        /* 62 */ [
          '.......o........',
          '......oYo.......',
          '.....oyyyo......',
          '.....oYYyo......',
          '.ooooryYYroooo..',
          'ryyYYyyyYYyyyYr.',
          'oYyyYYyyyYYyyyo.',
          'orYyyYYyyyYYyro.',
          'orrryyYYyyyrrro.',
          '.orryyyYYyyrro..',
          '..ooYyyyYYyoo...',
          '..oyYYyyyYYyo...',
          '.oYyyYyyyyYYyo..',
          'oyYYyrrrryyYYyo.',
          'oyyYrrrrrryyYYo.',
          'oYyrrrooorryyYo.',
          'orrrro...orrrro.',
          'orrro.....orrro.',
          'oooo.......oooo.',
        ],
        /* 63 */ [
          '.......o........',
          '......oYo.......',
          '.....oyyyo......',
          '.....oYYyo......',
          '.ooooryYYroooo..',
          'ryyYYyyyYYyyyYr.',
          'oYyyYYyyyYYyyyo.',
          'orYyyYYyyyYYyro.',
          'orrryyYYyyyrrro.',
          '.orryyyYYyyrro..',
          '..ooYyyyYYyoo...',
          '..oyYYyyyYYyo...',
          '.oYyyYyyyyYYyo..',
          'oyYYyrrrryyYYyo.',
          'oyyYrrrrrryyYYo.',
          'oYyrrrooorryyYo.',
          'orrrro...orrrro.',
          'orrro.....orrro.',
          'oooo.......oooo.',
        ],
      ],
    };

    function paletteFor(id) {
      return PALETTE_OF[id] || PALETTE_OF.green;
    }


    /* ------------------------------------------------------------------ *
     * 1a. Animation: the game's own frame sets, 95ms a frame
     * ------------------------------------------------------------------ */
    /* Each set is a run of 16x16 frames taken straight from the atlas. wave
       and cheer are one-shots: they play through once and fall back to the
       idle hop, so a reminder can interrupt a walk without leaving the sprite
       mid-gesture. */
    const FRAME_MS = 95;
    const STAR_MS = 70;
    const STAR_COLORS = { y: '#ffe100', Y: '#ffff87', o: '#740046', r: '#d95e42' };

    /* 走动类保持游戏原速；挥手、欢呼是「打招呼」的动作，慢一点才看得清。
       cheer 跑两遍：回合结束后那一瞬间人常常在看正文，一遍 1.4 秒会错过。 */
    const ANIM_SETS = {
      hop: { frames: SHEET.hop, ms: FRAME_MS },
      still: { frames: SHEET.still, ms: FRAME_MS },
      backhop: { frames: SHEET.backhop, ms: FRAME_MS },
      right: { frames: SHEET.right.concat([SHEET.right[0]]), ms: FRAME_MS },
      wave: { frames: SHEET.wave, ms: 150 },
      cheer: { frames: SHEET.cheer, ms: 170, loops: 2 },
      stretch: { frames: SHEET.stretch, ms: 170 },
      /* 漫游里「站住做动作」用的一套：更慢、多跑几遍，一闪就没了看不出来；
         欢呼故意用不带星星的那个名字，星星只跟着回合结束的 cheer 走 */
      idleStretch: { frames: SHEET.stretch, ms: 200, loops: 3 },
      idleCheer: { frames: SHEET.cheer, ms: 210, loops: 3 },
      star: { frames: SHEET.star, ms: STAR_MS },
    };
    const ONE_SHOT = { wave: true, cheer: true, stretch: true, idleStretch: true, idleCheer: true };
    /* 漫游途中偶尔插一个官方动作（伸懒腰 / 欢呼）：别太频繁，40 秒内最多一次，
       而且只在没朝上走的时候——朝上是背对观众的，做动作看不见 */
    const ROAM_IDLE_GAP_MS = 40_000;
    const ROAM_IDLE_CHANCE = 0.45;

    function toPixels(rows) {
      const pixels = [];
      for (let y = 0; y < rows.length; y += 1) {
        for (let x = 0; x < rows[y].length; x += 1) {
          const ch = rows[y][x];
          if (ch === '.' || ch === undefined) continue;
          pixels.push({ x, y, c: ch });
        }
      }
      return pixels;
    }

    const ANIM_PIXELS = {};
    Object.keys(ANIM_SETS).forEach((key) => {
      ANIM_PIXELS[key] = ANIM_SETS[key].frames.map(toPixels);
    });

    function spritePixels(name, frame) {
      const sets = ANIM_PIXELS[name] || ANIM_PIXELS.hop;
      const at = Math.max(0, Math.min(sets.length - 1, frame | 0));
      return sets[at] || sets[0];
    }

    /* 一帧 100 多个像素格，按颜色并成几条 path：换帧时 React 要 diff 的
       节点从上百个降到个位数（画出来和逐格 rect 一模一样，缓存住复用） */
    const PATH_CACHE = new Map();
    function pixelsToPaths(pixels, resolve, cell, cacheKey) {
      const hit = PATH_CACHE.get(cacheKey);
      if (hit) return hit;
      const byFill = new Map();
      for (let i = 0; i < pixels.length; i += 1) {
        const p = pixels[i];
        const fill = resolve(p);
        byFill.set(fill, (byFill.get(fill) || '') + 'M' + p.x + ' ' + p.y + 'h' + cell + 'v' + cell + 'h-' + cell + 'z');
      }
      const out = [];
      byFill.forEach((d, fill) => out.push({ fill, d }));
      PATH_CACHE.set(cacheKey, out);
      return out;
    }

    function PetSprite({ name, frame, mirror, size, color }) {
      const palette = paletteFor(color);
      const paths = pixelsToPaths(
        spritePixels(name, frame),
        (p) => palette[p.c] || STAR_COLORS[p.c] || palette.L,
        1.02,
        'pet|' + name + '|' + (frame | 0) + '|' + color,
      );
      return h(
        'svg',
        {
          className: 'jp-svg',
          width: size,
          height: size,
          viewBox: '0 0 16 19',
          'aria-hidden': 'true',
          focusable: 'false',
          style: {
            display: 'block',
            shapeRendering: 'crispEdges',
            transform: mirror ? 'scaleX(-1)' : undefined,
          },
        },
        /* 投影画成矢量（原来用 CSS drop-shadow 滤镜，漫游过渡时每帧都要重算） */
        h(
          'g',
          {
            'aria-hidden': 'true',
            fill: '#18220e',
            'fill-opacity': '0.22',
            transform: 'translate(0 ' + ((4 * 19) / size).toFixed(3) + ')',
          },
          paths.map((p) => h('path', { key: 'sh' + p.fill, d: p.d })),
        ),
        paths.map((p) => h('path', { key: p.fill, d: p.d, fill: p.fill })),
      );
    }

    /* The spinning star that hangs over a Junimo's head when a reply lands:
       the atlas' own eight-frame rotation, played above the sprite. */
    function StarRing({ frame, size }) {
      const pixels = spritePixels('star', frame);
      /* 边长取 16 的整数倍：每颗图集像素正好落成 k×k 个屏幕像素。
         不然 60px / 16 = 3.75，crispEdges 强行取整，最上面那行会被抹掉一半 */
      const box = Math.max(32, Math.round((size * 0.62) / 16) * 16);
      /* 图集里星星是 16 宽 19 高：顶上三行是尖角，之前按 16 高裁掉了 */
      const tall = Math.round((box * 19) / 16);
      const paths = pixelsToPaths(pixels, (p) => STAR_COLORS[p.c] || '#ffe100', 1, 'star|' + (frame | 0));
      return h(
        'svg',
        {
          className: 'jp-star',
          width: box,
          height: tall,
          viewBox: '0 0 16 19',
          'aria-hidden': 'true',
          focusable: 'false',
          style: { display: 'block', shapeRendering: 'crispEdges' },
        },
        paths.map((p) => h('path', { key: p.fill, d: p.d, fill: p.fill })),
      );
    }

    /* ------------------------------------------------------------------ *
     * 1b. Emote bubble — the Stardew speech bubble, minus the words.
     *     Junimos don't talk: they emote.
     * ------------------------------------------------------------------ */
    /* The game's own emote bubble: 14x14 pixels, taken from the emote sprites
       the wiki mirrors straight out of the game art. The bubble frame and the
       glyph are baked into a single sprite, exactly as the game draws them, so
       nothing is stamped into a frame any more — which is also what pushed
       every emote one pixel to the right before. */
    const EMOTE_BASE = { '0': '#3f3f3f', '1': '#cccccc', '2': '#f9f9f9' };

    const EMOTE_ART = {
      /* "!" — needs you: an approval or a permission prompt */
      alert: {
        ink: {},
        map: [
          '..0000000000..',
          '.012222222210.',
          '01222222222210',
          '02222200222220',
          '02222100222220',
          '02222100222220',
          '02222100222220',
          '02222100222220',
          '02222112222220',
          '02222200222220',
          '02222100222220',
          '01222222222210',
          '.012222222210.',
          '..0000000000..',
        ],
      },
      /* "?" — the agent is asking you something */
      question: {
        ink: {},
        map: [
          '..0000000000..',
          '.012222222210.',
          '01222222222210',
          '02222000022220',
          '02220011002220',
          '02221121002220',
          '02222220022220',
          '02222100222220',
          '02222112222220',
          '02222200222220',
          '02222100222220',
          '01222112222210',
          '.012222222210.',
          '..0000000000..',
        ],
      },
      /* heart — a reply landed */
      heart: {
        ink: { '3': '#ff515d', '4': '#9e3546', '5': '#ff8859', '6': '#ffcd59' },
        map: [
          '..0000000000..',
          '.012222222210.',
          '01223332333210',
          '02243334355320',
          '02243333356320',
          '02143333565320',
          '02143333553320',
          '02114333333120',
          '02211433331220',
          '02221143312220',
          '02222114122220',
          '01222211222210',
          '.012222222210.',
          '..0000000000..',
        ],
      },
      /* Zz — nothing is happening */
      sleep: {
        ink: {},
        map: [
          '..0000000000..',
          '.012222222210.',
          '01222222222210',
          '02220002222220',
          '02211102222220',
          '02222022000220',
          '02220221110220',
          '02210002202220',
          '02211122022220',
          '02222221000220',
          '02222221112220',
          '01222222222210',
          '.012222222210.',
          '..0000000000..',
        ],
      },
      /* smiley — the default friendly face */
      happy: {
        ink: { '3': '#f7cfd9' },
        map: [
          '..0000000000..',
          '.012222222210.',
          '01222222222210',
          '02220222202220',
          '02220222202220',
          '02220222202220',
          '02332222223320',
          '02222222222220',
          '02202200220220',
          '02220022002220',
          '02222222222220',
          '01222222222210',
          '.012222222210.',
          '..0000000000..',
        ],
      },
      /* X — something went wrong */
      x: {
        ink: { '3': '#7f7f7f' },
        map: [
          '..0000000000..',
          '.012222222210.',
          '01222222222210',
          '02332222233220',
          '02300222303220',
          '02230010002220',
          '02220000022220',
          '02221000122220',
          '02220000022220',
          '02200010032220',
          '02303222003220',
          '01232222233210',
          '.012222222210.',
          '..0000000000..',
        ],
      },
      /* note — a session is busy working */
      note: {
        ink: { '3': '#565656', '4': '#7f7f7f' },
        map: [
          '..0000000000..',
          '.012222222210.',
          '01222222222210',
          '02222220022220',
          '02222220302220',
          '02222220131220',
          '02222210121220',
          '02221000122220',
          '02220430122220',
          '02220300122220',
          '02221001122220',
          '01222222222210',
          '.012222222210.',
          '..0000000000..',
        ],
      },
      angry: {
        ink: { '3': '#7f7f7f' },
        map: [
          '..0000000000..',
          '.012222222210.',
          '01222222222210',
          '02222223222220',
          '02223230323220',
          '02032302232220',
          '02022200033220',
          '02203323232320',
          '02202322323220',
          '02320200232220',
          '02222322022220',
          '01222222222210',
          '.012222222210.',
          '..0000000000..',
        ],
      },
      blush: {
        ink: { '3': '#333333', '4': '#f7cfd9' },
        map: [
          '..0000000000..',
          '.012222222210.',
          '01220222202210',
          '02202222220220',
          '02222222222220',
          '02223222232220',
          '02441222214420',
          '02442222224420',
          '02222222222220',
          '02221222012220',
          '02221020122220',
          '01222202222210',
          '.012222222210.',
          '..0000000000..',
        ],
      },
      pause: {
        ink: { '3': '#7f7f7f' },
        map: [
          '..0000000000..',
          '.012222222210.',
          '01222222222210',
          '02222222222220',
          '02222222222220',
          '02222222222220',
          '02032203220320',
          '01002100210020',
          '01122112211220',
          '02222222222220',
          '02222222222220',
          '01222222222210',
          '.012222222210.',
          '..0000000000..',
        ],
      },
      sad: {
        ink: { '3': '#23a4ef', '4': '#0054d3' },
        map: [
          '..0000000000..',
          '.012222222210.',
          '01222212222210',
          '02222232222220',
          '02222133222220',
          '02222333122220',
          '02224333322220',
          '02224332322220',
          '02224433422220',
          '02221444122220',
          '02222111222220',
          '01222222222210',
          '.012222222210.',
          '..0000000000..',
        ],
      },
      game: {
        ink: { '3': '#7f7f7f', '4': '#565656', '5': '#265dcc', '6': '#008c19', '7': '#ff0004', '8': '#d800ff' },
        map: [
          '..0000000000..',
          '.012221022210.',
          '01222201222210',
          '02222202222220',
          '02223404432220',
          '02232222223220',
          '02323111152320',
          '04233311617240',
          '04213111181240',
          '02411000011420',
          '02200333300220',
          '01221111112210',
          '.012222222210.',
          '..0000000000..',
        ],
      },
    };

    const EMOTE_RECTS = {};
    Object.keys(EMOTE_ART).forEach((key) => {
      const art = EMOTE_ART[key];
      const palette = Object.assign({}, EMOTE_BASE, art.ink);
      const rects = [];
      art.map.forEach((row, y) => {
        for (let x = 0; x < row.length; x += 1) {
          const fill = palette[row[x]];
          if (!fill) continue;
          rects.push({ x, y, fill });
        }
      });
      /* Drawn verbatim: the game's own emote sprites already sit centred in
         their bubble (the pause dots land on columns 2-3 / 6-7 / 10-11, the
         smiley eyes on 4 and 9, the heart on 3-11), so any extra nudge would
         only push them off centre. */
      EMOTE_RECTS[key] = rects;
    });

    /* The bubble is drawn at the Junimo's own pixel scale — 14 cells out of
       the 16-cell box — so it sits over the head exactly as big as the game
       draws it. */
    function Bubble({ emote, size, down }) {
      const rects = EMOTE_RECTS[emote] || EMOTE_RECTS.alert;
      const width = Math.max(48, Math.round(size * 0.79));
      return h(
        'svg',
        {
          className: 'jp-bubble-svg' + (down ? ' jp-bubble-down' : ''),
          width,
          height: width,
          viewBox: '0 0 14 14',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        pixelsToPaths(rects, (r) => r.fill, 1.04, 'emote|' + emote).map((p) =>
          h('path', { key: p.fill, d: p.d, fill: p.fill }),
        ),
      );
    }

    /* 帧推进单独一个组件：95ms 一次的 setState 只重渲染这一小块，
       不再把整张卡片/便签/菜单跟着重渲染 */
    function AnimatedPet({ sprite, still, size, color, store }) {
      const [frame, setFrame] = React.useState(0);
      const [starFrame, setStarFrame] = React.useState(0);

      React.useEffect(() => {
        /* 静止 = 站定：正面、没有手脚的那一帧。切到静止时不管之前在播什么，
           一律回到这一帧，不然会停在转身/侧身动作上 */
        if (still) {
          if (sprite.name !== 'still' || sprite.mirror) {
            store.set({ sprite: { name: 'still', mirror: false, seq: sprite.seq } });
            return undefined;
          }
          setFrame(0);
          return undefined;
        }
        const spec = ANIM_SETS[sprite.name] || ANIM_SETS.hop;
        let i = 0;
        let left = spec.loops || 1;
        setFrame(0);
        const id = window.setInterval(() => {
          i += 1;
          if (i >= spec.frames.length) {
            if (ONE_SHOT[sprite.name]) {
              left -= 1;
              if (left > 0) {
                i = 0;
                setFrame(0);
                return;
              }
              store.set({ sprite: { name: 'hop', mirror: false, seq: sprite.seq } });
              return;
            }
            i = 0;
          }
          setFrame(i);
        }, spec.ms);
        return () => window.clearInterval(id);
      }, [sprite.name, sprite.seq, still]);

      /* 欢呼时头顶的星星单独走一套 70ms 的帧 */
      React.useEffect(() => {
        if (sprite.name !== 'cheer') return undefined;
        let i = 0;
        setStarFrame(0);
        const id = window.setInterval(() => {
          i = (i + 1) % ANIM_SETS.star.frames.length;
          setStarFrame(i);
        }, STAR_MS);
        return () => window.clearInterval(id);
      }, [sprite.name, sprite.seq]);

      return h(
        'span',
        { className: 'jp-body', 'data-jp-frame': String(frame) },
        sprite.name === 'cheer' ? h(StarRing, { frame: starFrame, size }) : null,
        h(PetSprite, { name: sprite.name, frame, mirror: sprite.mirror, size, color }),
      );
    }

    /* ------------------------------------------------------------------ *
     * 2. Voice: the game's own Junimo meep
     *    junimoMeep1, cue 232 of Content/XACT/Sound Bank.xsb, resolved
     *    through its sound entry to wave 306 of Wave Bank.xwb and decoded
     *    from XACT MS-ADPCM (140-byte blocks, 44080 Hz) into a 0.21 s WAV.
     *    It is embedded below as base64, so nothing is fetched. Phrases are
     *    made by replaying it at different rates. If it cannot be decoded, a
     *    synthesised chirp steps in.
     * ------------------------------------------------------------------ */
    const CLIPS = { meep: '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' };

    const Voice = (() => {
      const buffers = {};
      const loading = {};
      let context = null;
      let master = null;

      function ensure() {
        if (context) {
          if (context.state === 'suspended') context.resume();
          return context;
        }
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        try {
          context = new Ctor();
          master = context.createGain();
          master.gain.value = 0.5;
          master.connect(context.destination);
        } catch (error) {
          context = null;
          master = null;
        }
        return context;
      }

      function blip(at, freq, dur, options) {
        const opts = options || {};
        const ac = ensure();
        if (!ac) return;
        try {
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          const t0 = ac.currentTime + at;
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t0);
          if (opts.slide) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * opts.slide), t0 + dur);
          }
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.exponentialRampToValueAtTime(opts.gain || 0.2, t0 + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
          osc.connect(gain);
          gain.connect(master);
          osc.start(t0);
          osc.stop(t0 + dur + 0.03);
        } catch (error) {
          /* ignore */
        }
      }

      const MOTIFS = {
        approval() {
          blip(0, 784, 0.1, { gain: 0.2 });
          blip(0.14, 988, 0.1, { gain: 0.2 });
          blip(0.28, 1319, 0.3, { gain: 0.22, slide: 1.2 });
          blip(0.62, 1568, 0.16, { gain: 0.14, slide: 1.08 });
        },
        done() {
          blip(0, 880, 0.1, { gain: 0.19 });
          blip(0.11, 1109, 0.1, { gain: 0.19 });
          blip(0.22, 1319, 0.1, { gain: 0.19 });
          blip(0.34, 1760, 0.26, { gain: 0.2, slide: 1.05 });
        },
        hello() {
          blip(0, 1046, 0.09, { gain: 0.16 });
          blip(0.12, 1568, 0.18, { gain: 0.16, slide: 1.1 });
        },
        error() {
          blip(0, 523, 0.18, { gain: 0.17, slide: 0.8 });
          blip(0.2, 392, 0.32, { gain: 0.16, slide: 0.72 });
        },
      };

      /* The game's own junimoMeep1, replayed as little chirp phrases. A rate
         above 1 raises the pitch, so "done" reads happier than "alert". */
      const PHRASES = {
        approval: { gain: 1, notes: [{ at: 0, rate: 1 }, { at: 0.17, rate: 1 }] },
        done: { gain: 0.95, notes: [{ at: 0, rate: 1 }, { at: 0.14, rate: 1.12 }, { at: 0.28, rate: 1.26 }] },
        hello: { gain: 0.8, notes: [{ at: 0, rate: 1.09 }] },
        error: { gain: 0.85, notes: [{ at: 0, rate: 0.85 }, { at: 0.18, rate: 0.76 }] },
        /* two short chirps, then the same again: a call you cannot mistake
           for the single "done" chirp */
        call: { gain: 0.95, notes: [{ at: 0, rate: 1.02 }, { at: 0.2, rate: 1.02 }, { at: 0.55, rate: 1.02 }, { at: 0.75, rate: 1.02 }] },
      };

      /* Decode the embedded WAV by hand: no fetch, no data: URL, so a strict
         content-security-policy can never silence the pet. */
      function base64ToBuffer(b64) {
        const bin = window.atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        return bytes.buffer;
      }

      function load(ac) {
        if (buffers.meep) return Promise.resolve(buffers.meep);
        if (loading.meep) return loading.meep;
        loading.meep = new Promise((resolve, reject) => {
          ac.decodeAudioData(base64ToBuffer(CLIPS.meep), resolve, reject);
        })
          .then((buf) => {
            buffers.meep = buf;
            delete loading.meep;
            return buf;
          })
          .catch(() => {
            delete loading.meep;
            return null;
          });
        return loading.meep;
      }

      function playPhrase(ac, kind) {
        const phrase = PHRASES[kind];
        load(ac).then((buf) => {
          if (!buf) {
            const fallback = MOTIFS[kind];
            try {
              if (fallback) fallback();
            } catch (error) {
              /* ignore */
            }
            return;
          }
          try {
            const now = ac.currentTime;
            phrase.notes.forEach((note) => {
              const node = ac.createBufferSource();
              const gain = ac.createGain();
              gain.gain.value = phrase.gain;
              node.buffer = buf;
              node.playbackRate.value = note.rate;
              node.connect(gain);
              gain.connect(master);
              node.start(now + note.at);
            });
          } catch (error) {
            /* ignore */
          }
        });
      }

      return {
        unlock() {
          const ac = ensure();
          if (!ac) return;
          load(ac);
        },
        play(kind) {
          try {
            const ac = ensure();
            if (!ac) return;
            if (PHRASES[kind]) {
              playPhrase(ac, kind);
              return;
            }
            const motif = MOTIFS[kind];
            if (motif) motif();
          } catch (error) {
            /* audio is a bonus, never a blocker */
          }
        },
      };
    })();

    /* ------------------------------------------------------------------ *
     * 3. Tiny store + persisted preferences
     * ------------------------------------------------------------------ */
    const STORE_KEY = 'dsh-junimo-pet:v1';
    const SIZES = [72, 96, 128];

    function loadPrefs() {
      const base = {
        x: null,
        y: null,
        size: 96,
        muted: false,
        color: 'green',
        mood: true,
        still: true,
        /* 漫游：静止关掉之后才会出现在菜单里，默认关 */
        roam: false,
        /* 播报开关按会话算：{ 会话 id: true }。没有条目的会话（含新会话）一律关 */
        talkBySession: {},
        /* 便签一次最多贴几张图 */
        noteMaxImages: 4,
        aiProvider: '',
        aiModel: '',
        /* 摘要保留：默认关，只留最新的一条；打开后按 keepCount 留几条 */
        keep: false,
        keepCount: 6,
        /* 摘要卡片自己记住的宽高（0 = 跟着内容自适应） */
        cardW: 0,
        cardH: 0,
        /* 卡片/便签上次是不是开着的（用户主动关掉才记 false） */
        cardLeft: null,
        cardTop: null,
        cardOpen: false,
        noteOpen: false,
      };
      try {
        const raw = window.localStorage.getItem(STORE_KEY);
        if (!raw) return base;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return base;
        return {
          x: typeof parsed.x === 'number' && Number.isFinite(parsed.x) ? parsed.x : null,
          y: typeof parsed.y === 'number' && Number.isFinite(parsed.y) ? parsed.y : null,
          size: SIZES.indexOf(parsed.size) >= 0 ? parsed.size : base.size,
          muted: parsed.muted === true,
          color: typeof parsed.color === 'string' && PALETTE_OF[parsed.color] ? parsed.color : 'green',
          mood: parsed.mood !== false,
          still: parsed.still !== false,
          roam: parsed.roam === true,

          /* 每个会话各开各的；老版本那个全局 talk 不再用（新会话默认关） */
          noteMaxImages:
            typeof parsed.noteMaxImages === 'number' && parsed.noteMaxImages >= 1 && parsed.noteMaxImages <= 9
              ? Math.round(parsed.noteMaxImages)
              : base.noteMaxImages,
          talkBySession: (() => {
            const raw = parsed.talkBySession && typeof parsed.talkBySession === 'object' ? parsed.talkBySession : {};
            const out = {};
            let n = 0;
            for (const key of Object.keys(raw)) {
              if (!key || typeof raw[key] !== 'boolean') continue;
              if (n >= 200) break;
              out[key] = raw[key];
              n += 1;
            }
            return out;
          })(),
          cardW: typeof parsed.cardW === 'number' && parsed.cardW >= 180 && parsed.cardW <= 560 ? Math.round(parsed.cardW) : 0,
          cardH: typeof parsed.cardH === 'number' && parsed.cardH >= 56 && parsed.cardH <= 520 ? Math.round(parsed.cardH) : 0,
          cardLeft: typeof parsed.cardLeft === 'number' && Number.isFinite(parsed.cardLeft) ? Math.round(parsed.cardLeft) : null,
          cardTop: typeof parsed.cardTop === 'number' && Number.isFinite(parsed.cardTop) ? Math.round(parsed.cardTop) : null,
          cardOpen: parsed.cardOpen === true,
          noteOpen: parsed.noteOpen === true,
          keep: parsed.keep === true,
          keepCount: typeof parsed.keepCount === 'number' && parsed.keepCount >= 2 && parsed.keepCount <= 20 ? Math.round(parsed.keepCount) : base.keepCount,
          aiProvider: typeof parsed.aiProvider === 'string' ? parsed.aiProvider : '',
          aiModel: typeof parsed.aiModel === 'string' ? parsed.aiModel : '',
        };
      } catch (error) {
        return base;
      }
    }

    function savePrefs(prefs) {
      try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
      } catch (error) {
        /* private mode, quota, ... — the pet still works for this session */
      }
    }

    function createStore(initial) {
      let state = initial;
      const listeners = new Set();
      return {
        get() {
          return state;
        },
        set(patch) {
          state = Object.assign({}, state, patch);
          listeners.forEach((listener) => {
            try {
              listener(state);
            } catch (error) {
              /* a broken listener must not take the pet down */
            }
          });
        },
        subscribe(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      };
    }

    /* ------------------------------------------------------------------ *
     * 4. Copy
     * ------------------------------------------------------------------ */
    const COPY = {
      zh: {
        sound: '声音',
        test: '试听提醒',
        color: '颜色',
        mood: '心情气泡',
        emote: '主动对话',
        emoteHint: '让模型在合适的时候主动做个表情、说一句话。默认关；关着的时候这个工具不会注册，不花任何 token',
        emoteAsk: '主动对话',
        emoteAskWhat: '打开后，祝尼魔会在合适的时候做表情、说句话——你累了安慰一句、便签里的待办快到点提醒一声、活干完了应一下。',
        emoteAskModel: '请注意，该功能用的是DSH当前会话的模型，而非插件中选择的模型。',
        emoteAskCost: '代价是这个工具的说明会进入每一次请求，大约 250 token；关掉后立刻注销，一个 token 都不占。',
        emoteAskOk: '打开',
        emoteAskNo: '算了',
        still: '静止',
        roam: '漫游',
        roamHint: '在屏幕范围内随机走动（提醒卡片出现时会停下）',
        talk: 'AI 播报',
        talkHint: '每个会话各开各的，新会话默认关',
        talkNoSeat: '还不知道现在是哪个会话，先开一个会话再点',
        noteImages: '便签图片',
        noteImagesHint: '便签一次最多能贴几张图片',
        view: '查看图片',
        viewFit: '适应',
        model: '模型',
        none: '未选',
        loading: '正在读取模型列表…',
        noModels: '没有可用的模型',
        modelHint: '选一个模型，AI 播报会用这个，而不是当前会话的模型',
        stillHint: '停止蹦跳（声音和气泡照常）',
        doneLine: '对话回复结束了!',
        talkTitle: '祝尼魔:',
        size: '大小',
        keep: '摘要保留',
        keepCount: '保留条数',
        keepHint: '关掉就只留最新一条摘要，不保留翻页历史',
        stop: '停止',
        retry: '重试',
        on: '开',
        off: '关',
        name: '祝尼魔',
        note: '便签',
      },
      en: {
        sound: 'Sound',
        test: 'Test chirp',
        color: 'Colour',
        mood: 'Mood bubble',
        emote: 'Reactive chat',
        emoteHint: 'Let the model make the pet react on its own. Off by default; while off the tool is never registered, so it costs no tokens',
        emoteAsk: 'Reactive chat',
        emoteAskWhat: 'Once on, the model of the current session (the one talking to you) may make the Junimo react at fitting moments — comfort you when you sound tired, nudge about a todo in the note that is coming due, acknowledge a finished task.',
        emoteAskModel: 'It uses the current session model; the plugin does not call any other model.',
        emoteAskCost: 'The cost is this tool description riding along in every request, roughly 250 tokens. Turned off it is deregistered and costs nothing.',
        emoteAskOk: 'Turn on',
        emoteAskNo: 'Cancel',
        still: 'Hold still',
        roam: 'Roam',
        roamHint: 'Wander around the screen (pauses while a reminder is up)',
        talk: 'AI recap',
        talkHint: 'Each session has its own switch; new sessions start off',
        talkNoSeat: 'No session known yet — open one first',
        noteImages: 'Note images',
        noteImagesHint: 'How many images a note can hold',
        view: 'View image',
        viewFit: 'Fit',
        model: 'Model',
        none: 'none',
        loading: 'Loading models…',
        noModels: 'No models available',
        modelHint: 'Recaps use this model instead of the conversation one',
        stillHint: 'Stop bouncing (sound and bubble keep working)',
        doneLine: 'Reply finished!',
        talkTitle: 'Junimo:',
        size: 'Size',
        keep: 'Keep recaps',
        keepCount: 'How many',
        keepHint: 'Off keeps only the newest recap, no paging history',
        stop: 'Stop',
        retry: 'Retry',
        on: 'on',
        off: 'off',
        name: 'Junimo',
        note: 'Note',
      },
    };

    function copyFor(active) {
      return String(active || '').toLowerCase().indexOf('zh') === 0 ? COPY.zh : COPY.en;
    }

    /* ------------------------------------------------------------------ *
     * 5. Session watcher: approval + turn-finished detection
     * ------------------------------------------------------------------ */
    function probe(scope, path) {
      if (!scope) return undefined;
      const parts = String(path).split('.');
      let cursor = scope;
      for (let i = 0; i < parts.length; i += 1) {
        if (cursor == null) return undefined;
        try {
          cursor = cursor[parts[i]];
        } catch (error) {
          return undefined;
        }
      }
      return cursor;
    }

    function readable(source) {
      return !!source && typeof source.getSnapshot === 'function';
    }

    /* ------------------------------------------------------------------ *
     * 7a. Recap memory
     *     Each session keeps its last few AI recaps, so a recap that lands
     *     while you are looking elsewhere is still there when you come back,
     *     and the one before it is not lost either.
     * ------------------------------------------------------------------ */
    const RECAP_KEEP = 6;      /* per session */
    const RECAP_SESSIONS = 50; /* sessions remembered at once */
    /* 摘要要活过重启：存在 localStorage 里（12 个会话 × 6 条 ≈ 十几 KB） */
    const RECAP_KEY = 'dsh-junimo-pet:recaps';

    function loadRecaps(keep, keepCount) {
      const limit = recapLimit(keep, keepCount);
      try {
        const raw = window.localStorage.getItem(RECAP_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return {};
        const out = {};
        Object.keys(parsed).forEach((id) => {
          const bag = parsed[id];
          if (!bag || !Array.isArray(bag.list)) return;
          const list = bag.list
            .filter((item) => item && typeof item.line === 'string' && typeof item.at === 'number')
            .slice(0, limit);
          if (!list.length) return;
          out[id] = {
            list,
            index: 0,
            seenAt: typeof bag.seenAt === 'number' ? bag.seenAt : 0,
          };
        });
        const ids = Object.keys(out);
        if (ids.length > RECAP_SESSIONS) {
          ids
            .sort((a, b) => (out[a].list[0].at || 0) - (out[b].list[0].at || 0))
            .slice(0, ids.length - RECAP_SESSIONS)
            .forEach((old) => {
              delete out[old];
            });
        }
        return out;
      } catch (error) {
        return {};
      }
    }

    function saveRecaps(recaps) {
      try {
        window.localStorage.setItem(RECAP_KEY, JSON.stringify(recaps || {}));
      } catch (error) {
        /* quota / private mode: the recaps still work for this run */
      }
    }

    /* session ids reach the browser in two shapes: "uuid" and "session-uuid" */
    function bareId(value) {
      return String(value == null ? '' : value).replace(/^session-/, '');
    }

    function sameSession(a, b) {
      if (a == null || b == null || a === '' || b === '') return false;
      return bareId(a) === bareId(b);
    }

    /* 播报开关按会话算：每个会话各开各的，没设过的（含新会话）一律关 */
    function talkOnFor(prefs, sessionId) {
      const key = sessionId == null ? '' : bareId(sessionId);
      const map = prefs && prefs.talkBySession && typeof prefs.talkBySession === 'object' ? prefs.talkBySession : null;
      return Boolean(key && map && map[key] === true);
    }

    /* newest first; returns a fresh object, never mutates the old one */
    function recapLimit(keep, keepCount) {
      if (!keep) return 1; /* 关着就只留最新的一条 */
      const n = Math.round(Number(keepCount));
      return Math.max(2, Math.min(20, Number.isFinite(n) && n > 0 ? n : RECAP_KEEP));
    }

    function pushRecap(recaps, id, entry, keep, keepCount) {
      const base = recaps && typeof recaps === 'object' ? recaps : {};
      const bag = base[id] && Array.isArray(base[id].list) ? base[id] : null;
      const rest = (bag ? bag.list : []).filter((item) => item && item.at !== entry.at);
      const prevIndex = bag && typeof bag.index === 'number' ? bag.index : 0;
      const limit = recapLimit(keep, keepCount);
      const list = [entry].concat(rest).slice(0, limit);
      /* 你正在往回翻（不在最新一页）时，新的一条插到最前面：页码顺延一格，
         你看到的还是同一条，不会被打断；停在最新一页时就跟着最新的走 */
      const index = limit <= 1 || prevIndex === 0 ? 0 : Math.min(prevIndex + 1, list.length - 1);
      const next = Object.assign({}, base);
      next[id] = {
        list,
        index,
        seenAt: bag && bag.seenAt ? bag.seenAt : 0,
        /* 不在最新页时留个记号：翻页箭头上的小红点，提示「上面还有新的」 */
        freshAt: index > 0 ? Date.now() : 0,
      };
      const ids = Object.keys(next);
      if (ids.length > RECAP_SESSIONS) {
        ids
          .sort((a, b) => {
            const at = (key) => (next[key].list[0] ? next[key].list[0].at : 0);
            return at(a) - at(b);
          })
          .slice(0, ids.length - RECAP_SESSIONS)
          .forEach((old) => {
            delete next[old];
          });
      }
      return next;
    }

    /* 按当前保留设置裁剪已经存在的摘要（改条数、关掉保留都要立刻生效） */
    /* the session holding the newest recap (fallback when no seat is mounted) */
    function latestRecapSession(recaps) {
      if (!recaps || typeof recaps !== 'object') return null;
      let best = null;
      let bestAt = -1;
      Object.keys(recaps).forEach((id) => {
        const bag = recaps[id];
        const at = bag && Array.isArray(bag.list) && bag.list[0] ? bag.list[0].at || 0 : -1;
        if (at > bestAt) {
          bestAt = at;
          best = id;
        }
      });
      return best;
    }

    /* the entry a session is currently showing, plus where it sits in history */
    function recapEntry(recaps, id, index) {
      /* 会话 id 有 uuid / session-uuid 两种写法：侧栏给的和存的时候用的
         可能不是同一种，直接按 key 查会漏，这里再按「去掉 session- 前缀」对一次 */
      let bag = recaps && id != null ? recaps[id] : null;
      if (!bag && recaps && id != null) {
        const want = bareId(id);
        const hit = Object.keys(recaps).find((key) => bareId(key) === want);
        if (hit) bag = recaps[hit];
      }
      if (!bag || !Array.isArray(bag.list) || !bag.list.length) return null;
      const i = Math.min(Math.max(0, index || 0), bag.list.length - 1);
      return { entry: bag.list[i], index: i, total: bag.list.length, seenAt: bag.seenAt || 0 };
    }

    function createWatcher(ctx, onEvent) {
      let statusSource = null;
      let pendingSource = null;

      /* 0.3 起浏览器这边没有 `ctx.sessions.status` 了（会话状态搬到了宿主），
         所以状态从插件自己的 /status 拿：宿主听 agent/status、approval/request
         这些事件，这里每轮 tick 拉一次。旧版本的服务还在时照样一起读。 */
      let hostRows = new Map();
      let hostInFlight = false;

      function refreshHost() {
        if (hostInFlight || typeof fetch !== 'function') return;
        let request;
        try {
          request = fetch(HOST_API + '/status', { headers: { accept: 'application/json' } });
        } catch (error) {
          return;
        }
        if (!request || typeof request.then !== 'function') return;
        hostInFlight = true;
        request
          .then((res) => (res && res.ok ? res.json() : null))
          .then((data) => {
            hostInFlight = false;
            if (!data || data.ok !== true || !Array.isArray(data.sessions)) return;
            const next = new Map();
            data.sessions.forEach((row) => {
              if (!row || row.id == null) return;
              next.set(String(row.id), {
                title: typeof row.title === 'string' ? row.title : '',
                running: row.running === true,
                pending: row.pending || null,
              });
            });
            hostRows = next;
          })
          .catch(() => {
            hostInFlight = false;
          });
      }

      function hostRow(id) {
        const key = String(id == null ? '' : id);
        if (!key) return null;
        const direct = hostRows.get(key);
        if (direct) return direct;
        /* 会话 id 有 uuid / session-uuid 两种写法，对不上就按去掉前缀再找一次 */
        const want = bareId(key);
        for (const [rowId, row] of hostRows) {
          if (bareId(rowId) === want) return row;
        }
        return null;
      }

      const bind = (scope) => {
        if (!scope) return;
        const status =
          probe(scope, 'uiSession.sessionStatus') ||
          probe(scope, 'sessionStatus') ||
          (probe(scope, 'uiSession') ? probe(probe(scope, 'uiSession'), 'sessionStatus') : null);
        if (readable(status)) statusSource = status;
        const pending =
          probe(scope, 'uiSession.pendingInteractions') ||
          probe(scope, 'pendingInteractions') ||
          (probe(scope, 'uiSession') ? probe(probe(scope, 'uiSession'), 'pendingInteractions') : null);
        if (readable(pending)) pendingSource = pending;
      };

      bind(ctx);
      if (typeof ctx.inject === 'function') {
        ['uiSession.sessionStatus', 'uiSession', 'sessions'].forEach((service) => {
          try {
            ctx.inject([service], (scope) => bind(scope));
          } catch (error) {
            /* service not present in this build — polling still covers it */
          }
        });
      }

      function statusMap() {
        const merged = new Map();
        hostRows.forEach((row, id) => {
          merged.set(id, { running: row.running === true, title: row.title, pendingInteraction: row.pending });
        });
        const absorb = (source) => {
          if (!readable(source)) return;
          let snapshot;
          try {
            snapshot = source.getSnapshot();
          } catch (error) {
            return;
          }
          if (!snapshot) return;
          const entries = snapshot instanceof Map ? Array.from(snapshot.entries()) : Object.entries(snapshot);
          for (const [id, row] of entries) {
            if (!row || typeof row !== 'object') continue;
            const key = String(id);
            merged.set(key, Object.assign({}, merged.get(key) || {}, row));
          }
        };
        try {
          absorb(ctx.sessions && ctx.sessions.status);
        } catch (error) {
          /* ignore */
        }
        absorb(statusSource);
        return merged;
      }

      function pendingMap() {
        const merged = new Map();
        hostRows.forEach((row, id) => {
          if (row.pending) merged.set(id, row.pending);
        });
        const absorb = (source) => {
          if (!readable(source)) return;
          let snapshot;
          try {
            snapshot = source.getSnapshot();
          } catch (error) {
            return;
          }
          if (!snapshot) return;
          const entries = snapshot instanceof Map ? Array.from(snapshot.entries()) : Object.entries(snapshot);
          for (const [id, row] of entries) {
            if (!row || typeof row !== 'object') continue;
            const key = String(id);
            if (!merged.has(key)) merged.set(key, row);
          }
        };
        absorb(pendingSource);
        for (const [id, row] of statusMap()) {
          if (row && row.pendingInteraction && !merged.has(id)) merged.set(id, row.pendingInteraction);
        }
        return merged;
      }

      function sessionTitle(id) {
        const host = hostRow(id);
        if (host && host.title) return String(host.title);
        try {
          const list = ctx.sessions && ctx.sessions.list && ctx.sessions.list.getSnapshot
            ? ctx.sessions.list.getSnapshot()
            : null;
          if (!list || !list.byId) return '';
          /* 会话 id 在浏览器里有两种写法（uuid / session-uuid），
             列表的键用哪种都得能查到，否则卡片上就只剩一串 id */
          const raw = String(id == null ? '' : id);
          const keys = [raw, raw.replace(/^session-/, ''), 'session-' + raw.replace(/^session-/, '')];
          const byId = list.byId;
          const lookup = (key) => {
            if (!key) return null;
            if (typeof byId.get === 'function') return byId.get(key) || null;
            return byId[key] || null;
          };
          for (let i = 0; i < keys.length; i += 1) {
            const row = lookup(keys[i]);
            if (row) {
              const name = row.title || row.displayTitle || row.name || '';
              if (name) return String(name);
            }
          }
          return '';
        } catch (error) {
          return '';
        }
      }

      const seen = new Map();
      /* 「回复完了」也要等一下再喊：状态在长回合里会抖（true/false 反复），
         抖一下就叫一声的话，你会听到一路啾啾啾 */
      const doneTimers = new Map();
      const DONE_GRACE = 1200;
      const scheduleDone = (id) => {
        if (doneTimers.has(id)) return;
        const timer = window.setTimeout(() => {
          doneTimers.delete(id);
          const row = statusMap().get(id);
          if (row && row.running) return;
          onEvent('done', { id, title: sessionTitle(id) });
        }, DONE_GRACE);
        doneTimers.set(id, timer);
      };
      const cancelDone = (id) => {
        const timer = doneTimers.get(id);
        if (timer) {
          window.clearTimeout(timer);
          doneTimers.delete(id);
        }
      };
      /* which sessions are waiting / still working: read straight from the
         session list, no model involved */
      const pendingIds = new Set();
      /* 在等我的是什么：审批 / 提问 / 密钥输入（request_secret）——提醒文案要分得清 */
      const pendingMeta = new Map();
      const runningIds = new Set();
      let lastPendingCount = -1;
      let stopped = false;

      function tick() {
        if (stopped) return;
        /* 拉一次宿主那边的最新状态：拉回来的是上一次请求的结果，
           所以这里只管发，读的是 hostRows 里已有的快照 */
        refreshHost();
        let statuses;
        let pending;
        try {
          statuses = statusMap();
          pending = pendingMap();
        } catch (error) {
          return;
        }
        const ids = new Set();
        statuses.forEach((_row, id) => ids.add(id));
        pending.forEach((_row, id) => ids.add(id));

        ids.forEach((id) => {
          const row = statuses.get(id) || {};
          const request = pending.get(id) || row.pendingInteraction || null;
          const running = !!row.running;
          const unread = !!row.completionUnread;
          const key = request && request.key != null ? String(request.key) : null;
          const previous = seen.get(id);

          if (!previous) {
            /* First sight: remember the state, but never fire for it. */
            seen.set(id, { running, key, unread });
            return;
          }

          if (key && key !== previous.key) {
            onEvent('approval', {
              id,
              key,
              tool: request.toolName || '',
              reason: request.reason || '',
              title: sessionTitle(id),
            });
          }
          /* only a real true->false transition is a finished reply: a session that
             was already running when we first looked never "finished" */
          if (running) cancelDone(id);
          else if (row.running === false && previous.running === true) scheduleDone(id);
          else if (unread && !previous.unread) scheduleDone(id);
          seen.set(id, { running, key, unread });
        });

        seen.forEach((_value, id) => {
          if (!ids.has(id)) seen.delete(id);
        });

        pendingIds.clear();
        pendingMeta.clear();
        pending.forEach((row, id) => {
          pendingIds.add(String(id));
          if (row && row.kind) pendingMeta.set(String(id), { kind: String(row.kind), reason: String(row.reason || '') });
        });
        runningIds.clear();
        statuses.forEach((row, id) => {
          if (row && row.running) runningIds.add(String(id));
        });
        const live = pending.size;
        let busy = 0;
        statuses.forEach((row) => {
          if (row && row.running) busy += 1;
        });
        if (live !== lastPendingCount || busy !== lastRunningCount) {
          lastPendingCount = live;
          lastRunningCount = busy;
          onEvent('sync', { count: live, running: busy });
        }
      }

      const disposers = [];
      [statusSource, pendingSource].forEach((source) => {
        if (source && typeof source.subscribe === 'function') {
          try {
            disposers.push(source.subscribe(tick));
          } catch (error) {
            /* fall back to the timer */
          }
        }
      });
      const timer = window.setInterval(tick, 900);
      disposers.push(() => window.clearInterval(timer));
      tick();

      /* a short label for one session: its title, or its id when it has none */
      /* 提醒和摘要卡片共用这一个取标题的函数 */
      const labelOf = (id) => {
        const title = sessionTitle(id);
        if (title) return title.slice(0, 24);
        const raw = String(id).replace(/^session-/, '');
        return raw.slice(0, 8);
      };

      const joinLabels = (ids) => {
        const labels = [];
        ids.forEach((id) => {
          const label = labelOf(id);
          if (label && labels.indexOf(label) < 0) labels.push(label);
        });
        if (!labels.length) return '';
        return labels.slice(0, 2).join('、');
      };

      return {
        runningIds() {
          return Array.from(runningIds);
        },
        labelOf(id) {
          return labelOf(id);
        },
        pendingLabel() {
          return joinLabels(pendingIds);
        },
        /* 第一个在等我的东西的类型与说明（没有就空串） */
        pendingKind() {
          for (const item of pendingMeta.values()) return item.kind;
          return '';
        },
        pendingReason() {
          for (const item of pendingMeta.values()) return item.reason;
          return '';
        },
        runningLabel() {
          return joinLabels(runningIds);
        },
        dispose() {
          stopped = true;
          disposers.forEach((off) => {
            try {
              if (typeof off === 'function') off();
            } catch (error) {
              /* ignore */
            }
          });
        },
      };
    }

    /* ------------------------------------------------------------------ *
     * 6. Styles
     * ------------------------------------------------------------------ */
    const CSS = `
.jp-root{position:fixed;z-index:2147483000;pointer-events:none;line-height:0;-webkit-app-region:no-drag}
/* 桌面壳把窗口顶部做成窗口拖动区，落在里面的元素收不到点击（同类问题：better-sidebar #103/#111）。
   每个可交互面都显式 no-drag，把宠物/便签从拖动区里挖出来 */
.jp-root,.jp-pet,.jp-note,.jp-note *,.jp-dlg,.jp-dlg *,.jp-menu,.jp-menu *,.jp-note-menu,.jp-note-menu *,.jp-picker,.jp-note-tip{-webkit-app-region:no-drag;app-region:no-drag}
/* 我们的挂载点是 body 的直接子元素，壳会给 body > :not(#root) 设 app-region，用 !important 抢回来 */
html[data-platform] body > [data-dsh-junimo-pet-overlay]{-webkit-app-region:no-drag!important;app-region:no-drag!important}
/* 像素风滚动条：8px 宽、方块滑块、2px 斜纹、无圆角 */
.jp-root ::-webkit-scrollbar{width:8px;height:8px}
.jp-root ::-webkit-scrollbar-track{background:#efe2c4;border-left:1px solid #dcc49a}
.jp-root ::-webkit-scrollbar-thumb{
  background-color:#c9a668;
  background-image:repeating-linear-gradient(0deg,#c9a668 0 2px,#d7b77e 2px 4px);
  border:1px solid #8a6b3a;
  border-radius:0;
  box-shadow:inset 1px 1px 0 #f6e6c4,inset -1px -1px 0 #a8874a;
}
.jp-root ::-webkit-scrollbar-thumb:hover{background-image:repeating-linear-gradient(0deg,#d3ae72 0 2px,#e2c78e 2px 4px)}
.jp-root ::-webkit-scrollbar-thumb:active{background-image:repeating-linear-gradient(0deg,#b8944f 0 2px,#c9a668 2px 4px)}
.jp-root ::-webkit-scrollbar-corner{background:#efe2c4}
.jp-root ::-webkit-scrollbar-button{display:none;width:0;height:0}
.jp-note-list,.jp-note-text,.jp-menu,.jp-picker,.jp-dlg{scrollbar-width:thin;scrollbar-color:#c9a668 #efe2c4}
.jp-root.jp-roaming{transition:left .76s linear,top .76s linear}
.jp-root.jp-yield{transition:left .18s ease-out,top .18s ease-out}
.jp-root.jp-yield .jp-dlg{transition:left .18s ease-out,top .18s ease-out}
.jp-dlg.jp-dlg-moving{transition:left .76s linear,top .76s linear}
.jp-body{position:relative;display:block;line-height:0}
.jp-star{position:absolute;left:50%;bottom:calc(100% - 7px);transform:translateX(-50%);pointer-events:none;overflow:visible;filter:drop-shadow(1px 1px 0 rgba(24,34,14,.22));animation:jp-star-in .18s steps(2,end)}
@keyframes jp-star-in{0%{opacity:0;transform:translateX(-50%) scale(.6)}100%{opacity:1;transform:translateX(-50%) scale(1)}}
.jp-pet{position:relative;display:block;padding:0;margin:0;border:0;background:none;line-height:0;cursor:grab;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-app-region:no-drag;overflow:visible}
.jp-pet:active{cursor:grabbing}
.jp-pet:focus-visible{outline:2px solid #7ac74f;outline-offset:4px}
.jp-svg{display:block;shape-rendering:crispEdges;image-rendering:pixelated;overflow:visible}
.jp-anim{display:block;transform-origin:50% 100%}
.jp-anim{transform-origin:50% 100%}
.jp-pose-error .jp-anim{animation:jp-shake .5s steps(1,end) 3}
.jp-eyes{transform-box:fill-box;transform-origin:center;animation:jp-blink 5.4s infinite}

@keyframes jp-idle{0%,100%{transform:translateY(0) scale(1,1)}18%{transform:translateY(-1.4px) scale(1.01,.99)}40%{transform:translateY(0) scale(1,1)}55%{transform:translateY(-10px) scale(.97,1.06)}63%{transform:translateY(-12px) scale(.98,1.04)}72%{transform:translateY(0) scale(1.05,.93)}80%{transform:translateY(0) scale(.98,1.03)}90%{transform:translateY(-1px) scale(1,1)}}
@keyframes jp-breathe{0%,100%{transform:translateY(0) scaleY(1)}45%{transform:translateY(-1.5px) scaleY(1.015)}62%{transform:translateY(0) scaleY(.985)}70%,86%{transform:translateY(0) scaleY(1)}88%{transform:translateY(-4px) scaleY(1.03)}92%{transform:translateY(0) scaleY(.97)}95%,100%{transform:translateY(0) scaleY(1)}}
@keyframes jp-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes jp-hop{0%,100%{transform:translateY(0)}40%{transform:translateY(-7px)}}
@keyframes jp-bounce{0%,100%{transform:translateY(0)}35%{transform:translateY(-9px)}70%{transform:translateY(-2px)}}
@keyframes jp-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-3px)}75%{transform:translateX(3px)}}
@keyframes jp-blink{0%,93%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}
.jp-bubble-svg.jp-bubble-down{top:calc(100% + 3px);bottom:auto;transform-origin:50% 0}
.jp-bubble-svg{position:absolute;left:50%;bottom:calc(100% + 3px);transform:translateX(-50%);transform-origin:50% 100%;pointer-events:none;filter:drop-shadow(2px 2px 0 rgba(24,34,14,.25));animation:jp-pop .26s steps(2,end)}
@keyframes jp-pop{0%{transform:translateX(-50%) scale(.5);opacity:0}100%{transform:translateX(-50%) scale(1);opacity:1}}
.jp-menu{overflow-x:hidden;font-family:'JunimoPixel',ui-monospace,SFMono-Regular,Menlo,"PingFang SC",monospace;-webkit-font-smoothing:none;position:absolute;left:50%;bottom:calc(100% + 14px);transform:translateX(-50%);min-width:150px;max-height:calc(100vh - 16px);max-height:calc(100dvh - 16px);overflow-y:auto;overscroll-behavior:contain;padding:6px;box-sizing:border-box;background:#fffdf2;border:2px solid #2c4416;box-shadow:3px 3px 0 rgba(24,34,14,.3);font-weight:600;font-size:12px;line-height:1.4;z-index:12;pointer-events:auto;text-align:left}
.jp-menu button{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:5px 7px;border:0;background:none;color:#22301a;font:inherit;text-align:left;cursor:pointer}
.jp-menu button:hover,.jp-menu button:focus-visible{background:#dff0c4;outline:none}
.jp-menu .jp-menu-value{color:#5c7040;font-weight:500}
/* 和菜单其它行同一套：无边框、悬停淡绿、数字用菜单的次级文字色 */
.jp-menu-step{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:5px 7px;color:#22301a}
.jp-menu-step-label{font-weight:600}
.jp-step{display:flex;align-items:center;gap:1px}
.jp-menu .jp-step button{display:block;width:16px;height:16px;padding:0;border:0;background:none;color:#22301a;font:inherit;line-height:16px;text-align:center;cursor:pointer;pointer-events:auto}
.jp-menu .jp-step button:hover:not(:disabled){background:#dff0c4}
.jp-menu .jp-step button:disabled{opacity:.3;cursor:default}
.jp-step-value{min-width:16px;text-align:center;color:#5c7040;font-weight:500}
.jp-recap-status{margin:2px 7px 4px;padding:3px 6px 2px;background:#f3f0e2;border-left:3px solid #8a9a6a;color:#4a5338;font-weight:500;line-height:1.35;word-break:break-all}
.jp-recap-status.jp-recap-actionable{border-left-color:#c8541e}
.jp-recap-text{word-break:break-all}
.jp-menu .jp-recap-act{display:block;width:100%;margin:3px 0 0;padding:3px 0 1px;border:0;border-top:1px dashed #cbbfa2;background:none;color:#8a3a12;font:inherit;font-weight:600;text-align:right;cursor:pointer;pointer-events:auto}
.jp-menu .jp-recap-act:hover,.jp-menu .jp-recap-act:focus-visible{background:#f6e3c9;outline:none}
.jp-recap-error{margin:2px 7px 4px;padding:3px 5px;background:#ffe9e3;border-left:3px solid #d4553b;color:#8a2f1c;font-weight:500;line-height:1.35;word-break:break-all}
.jp-note{position:fixed;z-index:9;display:flex;flex-direction:column;gap:6px;box-sizing:border-box;padding:8px;background:#fdf3d8;border:2px solid #7a4a21;box-shadow:inset 0 0 0 2px #e8c98f,3px 3px 0 rgba(24,34,14,.25);color:#3a2418;font-family:'JunimoPixel',ui-monospace,SFMono-Regular,Menlo,"PingFang SC",monospace;line-height:1.5;text-align:left;pointer-events:auto;-webkit-font-smoothing:none;overflow:hidden}
.jp-note-head{cursor:grab;user-select:none;-webkit-user-select:none;display:flex;align-items:center;justify-content:space-between;flex:0 0 auto;cursor:grab;touch-action:none;user-select:none}
.jp-note-head:active{cursor:grabbing}
.jp-note-name{font-weight:600;color:#5c3a18}
.jp-note-x{border:0;background:none;font:inherit;color:#7a4a21;cursor:pointer;padding:0 3px;line-height:1}
.jp-note-textwrap{position:relative;flex:0 0 auto}
.jp-note-text{display:block;width:100%;box-sizing:border-box;height:84px;min-height:48px;resize:none;padding:5px 6px;border:2px solid #c9a668;background:#fffdf6;color:#3a2418;font:inherit;line-height:1.5}
.jp-note-grip{position:absolute;left:0;right:0;bottom:-5px;height:10px;cursor:row-resize;touch-action:none}
.jp-note-grip::after{content:'';position:absolute;left:50%;bottom:2px;width:22px;height:2px;margin-left:-11px;background:#c9a668;opacity:.5}
.jp-note-grip:hover::after{opacity:1}
.jp-note-imgs{display:flex;flex-wrap:wrap;gap:5px;align-items:center;flex:0 0 auto;padding:3px 0}
.jp-note-img{position:relative;display:inline-flex}
.jp-note-img-pic{display:block;width:44px;height:44px;object-fit:cover;border:2px solid #c9a668;background:#fffdf6;box-sizing:border-box}
.jp-note-img-x{position:absolute;right:-6px;top:-6px;width:15px;height:15px;padding:0;border:2px solid #7a4a21;background:#e8c98f;color:#3a2418;font:inherit;font-size:11px;line-height:11px;cursor:pointer;box-shadow:1px 1px 0 rgba(24,34,14,.25)}
.jp-note-img-x:hover{background:#f3dcae}
.jp-note-img-count{font-size:.85em;color:#8a7a5a}
.jp-note-imghint{flex:0 0 auto;font-size:.85em;color:#8a2f1c}
.jp-view{position:fixed;left:0;top:0;right:0;bottom:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px;background:rgba(24,34,14,.72);overflow:hidden;pointer-events:auto}
.jp-view-bar{display:flex;align-items:center;gap:3px;padding:3px 6px;background:#fdf3d8;border:2px solid #7a4a21;box-shadow:2px 2px 0 rgba(24,34,14,.35);color:#3a2418;font-family:'JunimoPixel',ui-monospace,SFMono-Regular,Menlo,"PingFang SC",monospace}
.jp-view-btn{display:block;min-width:18px;height:18px;padding:0 4px;border:0;background:none;color:#3a2418;font:inherit;line-height:18px;text-align:center;cursor:pointer}
.jp-view-btn:hover:not(:disabled){background:#dff0c4}
.jp-view-btn:disabled{opacity:.3;cursor:default}
.jp-view-count,.jp-view-zoom{min-width:36px;text-align:center;color:#5c7040}
.jp-view-stage{position:relative;display:flex;align-items:center;justify-content:center;overflow:visible}
.jp-view-pic{display:block;max-width:86vw;max-height:74vh;background:#fffdf6;border:2px solid #7a4a21;box-shadow:3px 3px 0 rgba(24,34,14,.35);cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
.jp-view-pic:active{cursor:grabbing}
.jp-note-text::placeholder{color:#a89878}
.jp-note-actions{display:flex;gap:6px;flex:0 0 auto}
.jp-note-btn{flex:1;padding:4px 6px;border:2px solid #7a4a21;background:#e8c98f;color:#3a2418;font:inherit;font-weight:600;cursor:pointer}
.jp-note-btn:hover:not(:disabled){background:#f0d8a8}
.jp-note-btn:disabled{opacity:.6;cursor:default}
.jp-note-err{color:#8a2f1c;background:#ffe9e3;border-left:3px solid #d4553b;padding:3px 5px;word-break:break-all;flex:0 0 auto;display:flex;align-items:center;gap:6px;justify-content:space-between}
.jp-note-err-btn{flex:0 0 auto;font:inherit;font-size:.95em;padding:1px 6px;border:2px solid #8a2f1c;background:#fff;color:#8a2f1c;cursor:pointer;box-shadow:1px 1px 0 rgba(24,34,14,.25)}
.jp-note-body{display:flex;flex-direction:column;flex:1 1 auto;min-height:0}
.jp-note-sec{display:flex;flex-direction:column;min-height:0;overflow:hidden}
.jp-note-todos{flex-grow:0;flex-shrink:0}
.jp-note-notes{flex:1 1 auto}
.jp-note-title{display:flex;align-items:center;justify-content:space-between;gap:6px;flex:0 0 auto;font-weight:600;color:#7a4a21;border-bottom:1px dashed #c9a668;padding-bottom:2px;cursor:pointer;user-select:none;-webkit-user-select:none}
.jp-note-title:hover{color:#5d3617}
.jp-note-title-text{display:inline-flex;align-items:center;gap:3px}
.jp-note-caret{display:inline-block;width:1em;text-align:center;color:#a8874a;font-weight:400}
.jp-note-title:hover .jp-note-caret{color:#7a4a21}
.jp-note-sec-collapsed .jp-note-title{border-bottom-color:transparent}
.jp-note-tools{display:flex;align-items:center;gap:4px;flex:0 0 auto}
.jp-note-clear{flex:0 0 auto;padding:0 5px;border:1px solid #c9a668;background:transparent;color:#9a6a4a;font:inherit;font-size:.85em;line-height:1.4;cursor:pointer}
.jp-note-clear:hover{background:#f3dcc4;color:#8a2f1c}
.jp-note-clear-armed{background:#d4553b;border-color:#a83a24;color:#fff6f2;font-weight:600}
.jp-note-clear-armed:hover{background:#c0452d;color:#fff6f2}
.jp-note-copy{flex:0 0 auto;padding:0 5px;border:1px solid #c9a668;background:#f6e6c4;color:#7a4a21;font:inherit;font-size:.85em;line-height:1.4;cursor:pointer}
.jp-note-copy:hover{background:#efd9ab}
.jp-note-list{overflow-y:auto;overscroll-behavior:contain;min-height:0;flex:1 1 auto;display:flex;flex-direction:column;gap:3px;padding:2px 0}
.jp-note-split{position:relative;flex:0 0 auto;height:1px;margin:7px 0;background:#c9a668;cursor:row-resize;touch-action:none;user-select:none}
.jp-note-split::after{content:'';position:absolute;left:0;right:0;top:-6px;bottom:-6px}
.jp-note-split:hover{background:#a8874a}
.jp-note-item{display:flex;align-items:center;gap:6px}
.jp-note-check,.jp-note-allday-box{
  appearance:none;-webkit-appearance:none;margin:0;flex:0 0 auto;
  width:16px;height:16px;box-sizing:border-box;
  border:2px solid #8a6b3a;border-radius:0;
  background-color:#fffdf6;
  box-shadow:inset 1px 1px 0 #e4d3b4,1px 1px 0 #dcc49a;
  cursor:pointer;image-rendering:pixelated;
}
.jp-note-check:hover,.jp-note-allday-box:hover{border-color:#6f5429;background-color:#fff8e8}
.jp-note-check:checked,.jp-note-allday-box:checked{
  background-color:#c9a668;
  background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='6' height='6' shape-rendering='crispEdges'><g fill='%233a2418'><rect x='1' y='3' width='1' height='1'/><rect x='2' y='4' width='1' height='1'/><rect x='3' y='3' width='1' height='1'/><rect x='4' y='2' width='1' height='1'/><rect x='5' y='1' width='1' height='1'/></g></svg>");
  background-repeat:no-repeat;background-position:center;background-size:12px 12px;
  box-shadow:inset 1px 1px 0 #a8874a,1px 1px 0 #dcc49a;
}
.jp-note-check:focus-visible,.jp-note-allday-box:focus-visible{outline:2px solid #8fbf5a;outline-offset:1px}
.jp-note-done .jp-note-check:checked{background-color:#b8a888}
.jp-note-label{flex:1;min-width:0;word-break:break-word}
.jp-note-done .jp-note-label{text-decoration:line-through;color:#8a7a5a}
.jp-note-pill{flex:0 0 auto;display:inline-block;box-sizing:border-box;padding:0 5px;border:1px solid #dcc49a;border-radius:3px;background:#f3e6cb;color:#7a6444;font-size:.84em;line-height:1.6;text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums}
.jp-note-tip{position:fixed;z-index:2147483002;padding:1px 6px;border:1px solid #c9a668;background:#fffdf6;color:#3a2418;font-size:.85em;line-height:1.6;white-space:nowrap;box-shadow:2px 2px 0 rgba(58,36,24,.18);pointer-events:none}
.jp-note-count{width:7em;font-weight:700;background:#f7e8c8;color:#8a5a1c}
.jp-note-over{background:#fbe3d8;border-color:#e3b6a3;color:#a03d22}
.jp-note-line{word-break:break-word;padding-left:2px}
.jp-note-empty{color:#8a7a5a}
.jp-note-editing{display:flex;align-items:center;gap:4px;flex:1;min-width:0}
.jp-note-edit{flex:1;min-width:0;padding:0 4px;border:1px solid #c9a668;background:#fffdf6;color:#3a2418;font:inherit;line-height:1.4}
.jp-note-edit-time{flex:0 0 auto;width:10.2em;padding:0 2px;border:1px solid #c9a668;background:#fffdf6;color:#3a2418;font:inherit;font-size:.8em;line-height:1.4}
.jp-note-list-editing{display:flex;flex-direction:column;overflow:hidden}
.jp-note-editing-block{display:flex;flex-direction:column;gap:4px;width:100%;flex:1 1 auto;min-height:0}
.jp-note-allday{flex:0 0 auto;display:inline-flex;align-items:center;gap:2px;font-size:.82em;color:#7a6444;white-space:nowrap;cursor:pointer}

.jp-note-editwrap{display:flex;flex-direction:column;width:100%;flex:1 1 auto;min-height:0}
.jp-note-editwrap .jp-note-grip{position:static;left:auto;right:auto;bottom:auto;height:9px;margin-top:2px;border-top:1px dashed #d8bf8f}
.jp-note-edit-area{width:100%;box-sizing:border-box;min-height:48px;flex:1 1 auto;resize:none;padding:4px;border:1px solid #c9a668;background:#fffdf6;color:#3a2418;font:inherit;line-height:1.5}
.jp-note-editing-actions{flex:0 0 auto;display:flex;gap:4px;justify-content:flex-end}
.jp-note-mini{flex:0 0 auto;padding:1px 8px;font-size:.85em}
.jp-note-menu{position:fixed;z-index:10;display:flex;flex-direction:column;min-width:84px;padding:3px;background:#fdf3d8;border:2px solid #7a4a21;box-shadow:2px 2px 0 rgba(24,34,14,.25)}
.jp-note-menu button{border:0;background:none;padding:3px 8px;text-align:left;font:inherit;color:#3a2418;cursor:pointer}
.jp-note-menu button:hover{background:#e8c98f}
.jp-note-danger{color:#8a2f1c}
.jp-note-handle{position:absolute;z-index:2;touch-action:none}
.jp-note-handle-n{left:12px;right:12px;top:0;height:6px;cursor:ns-resize}
.jp-note-handle-s{left:12px;right:12px;bottom:0;height:6px;cursor:ns-resize}
.jp-note-handle-w{top:12px;bottom:12px;left:0;width:6px;cursor:ew-resize}
.jp-note-handle-e{top:12px;bottom:12px;right:0;width:6px;cursor:ew-resize}
.jp-note-handle-ne{top:0;right:0;width:12px;height:12px;cursor:nesw-resize}
.jp-note-handle-nw{top:0;left:0;width:12px;height:12px;cursor:nwse-resize}
.jp-note-handle-se{bottom:0;right:0;width:12px;height:12px;cursor:nwse-resize}
.jp-note-handle-sw{bottom:0;left:0;width:12px;height:12px;cursor:nesw-resize}
.jp-ask-mask{position:fixed;left:0;top:0;right:0;bottom:0;z-index:9;display:flex;align-items:center;justify-content:center;background:rgba(30,40,20,.28);pointer-events:auto;animation:jp-fade .14s steps(2,end)}
.jp-ask{box-sizing:border-box;width:min(340px,calc(100vw - 28px));max-height:min(70vh,70dvh);overflow-y:auto;overscroll-behavior:contain;padding:10px 12px 10px;border:2px solid #7a4a21;background:#fffdf6;box-shadow:4px 4px 0 rgba(24,34,14,.3);font-family:'JunimoPixel',ui-monospace,SFMono-Regular,Menlo,"PingFang SC",monospace;font-weight:600;line-height:1.55;color:#3a2418;-webkit-font-smoothing:none;text-align:left}
.jp-ask-head{font-size:1.1em;margin:0 0 6px;color:#5c3a18}
.jp-ask-p{margin:0 0 6px;font-size:.95em;color:#4a3322}
.jp-ask-p:last-of-type{margin-bottom:8px}
.jp-ask-acts{display:flex;justify-content:flex-end;gap:8px}
.jp-ask-acts button{font:inherit;font-size:.95em;padding:3px 12px;border:2px solid #7a4a21;background:#efe2c4;color:#3a2418;cursor:pointer;box-shadow:2px 2px 0 rgba(24,34,14,.25)}
.jp-ask-acts .jp-ask-ok{background:#d9e8b8}
.jp-ask-acts button:hover{background:#e8c98f}
.jp-ask-acts .jp-ask-ok:hover{background:#c9dd9d}
.jp-ask-acts button:active{transform:translate(1px,1px);box-shadow:none}
.jp-picker{pointer-events:auto;z-index:8;line-height:1.4;font-family:'JunimoPixel',ui-monospace,SFMono-Regular,Menlo,"PingFang SC",monospace;font-weight:600;-webkit-font-smoothing:none;text-align:left;min-width:180px;max-width:min(320px,calc(100vw - 24px));max-height:min(240px,40vh);max-height:min(240px,40dvh);overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;margin:4px 0 2px;padding:4px;border:2px solid #c9a668;background:#fffdf6}
.jp-picker-item{display:block;width:100%;text-align:left;padding:3px 6px;border:0;background:transparent;color:#3a2418;font:inherit;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
.jp-picker-item:hover{background:#e8c98f}
.jp-picker-active{background:#d9e8b8}
.jp-picker-note{padding:4px 6px;color:#7a6a4a}
.jp-menu .jp-menu-label{padding:6px 7px 1px;color:#5c7040;font-weight:500}
.jp-dlg{position:fixed;z-index:6;width:max-content;max-width:260px;padding:7px 11px 8px;background:#fdf3d8;border:2px solid #7a4a21;box-shadow:inset 0 0 0 2px #e8c98f,3px 3px 0 rgba(24,34,14,.25);color:#3a2418;font-family:'JunimoPixel',ui-monospace,SFMono-Regular,Menlo,"PingFang SC",monospace;font-weight:400;line-height:1.5;text-align:left;pointer-events:auto;cursor:grab;-webkit-font-smoothing:none;animation:jp-fade .16s steps(2,end)}
.jp-dlg-hidden{visibility:hidden}
.jp-dlg{display:flex;flex-direction:column;box-sizing:border-box}
.jp-dlg-body{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain}
.jp-dlg-grip{position:absolute;width:12px;height:12px;z-index:2;pointer-events:auto}
.jp-dlg-grip:hover{background:rgba(122,74,33,.22)}
.jp-dlg-grip-n{left:14px;right:14px;top:0;width:auto;height:8px;cursor:ns-resize}
.jp-dlg-grip-s{left:14px;right:14px;bottom:0;width:auto;height:8px;cursor:ns-resize}
.jp-dlg-grip-w{top:14px;bottom:14px;left:0;width:8px;height:auto;cursor:ew-resize}
.jp-dlg-grip-e{top:14px;bottom:14px;right:0;width:8px;height:auto;cursor:ew-resize}
.jp-dlg-head{-webkit-user-select:none;user-select:none;flex:0 0 auto;display:flex;align-items:center;gap:6px;margin-bottom:2px}
.jp-dlg-acts{flex:0 0 auto;display:flex;align-items:center;gap:2px;height:16px;margin-left:auto;position:relative;right:-10px}
.jp-dlg-head > .jp-dlg-title ~ .jp-dlg-acts{top:-6px}
.jp-pager{flex:0 0 auto;display:flex;align-items:center;height:16px;user-select:none}
.jp-pager-btn{position:relative;width:11px;height:16px;padding:0;border:0;background:none;color:#7a4a21;cursor:pointer;pointer-events:auto;display:flex;align-items:center;justify-content:center}
.jp-pager-btn::before{content:'';display:block;width:0;height:0;border-top:3px solid transparent;border-bottom:3px solid transparent}
.jp-pager-btn[data-jp-prev]::before{border-right:4px solid currentColor}
.jp-pager-btn[data-jp-next]::before{border-left:4px solid currentColor}
.jp-pager-btn:hover:not(:disabled){background:#d3a967}
.jp-pager-btn:disabled{opacity:.28;cursor:default}
.jp-pager-btn[data-fresh]::after{content:'';position:absolute;top:1px;right:0;width:3px;height:3px;background:#c8541e;box-shadow:0 0 0 1px #f4f0e4}
.jp-pager-count{min-width:20px;text-align:center;font-size:10px;line-height:16px;color:#7a4a21;letter-spacing:0}
.jp-dlg-x,.jp-dlg-copy{width:16px;height:16px;padding:0;border:0;background:#e8c98f;color:#5c3a18;font:inherit;line-height:15px;text-align:center;cursor:pointer;pointer-events:auto;display:flex;align-items:center;justify-content:center}
.jp-dlg-x:hover,.jp-dlg-copy:hover{background:#d3a967}
.jp-dlg-copy-done{background:#c3dc94;color:#33501a}

.jp-dlg-title{flex:1 1 auto;min-width:0;font-weight:600;color:#5c3a18;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.jp-dlg button{cursor:pointer}
.jp-dlg-line{white-space:normal;word-break:break-word}
.jp-dlg-extra{cursor:default;z-index:7;max-width:240px}
.jp-dlg-extra-done{border-color:#4c7a2a;box-shadow:inset 0 0 0 2px #cfe0a8,3px 3px 0 rgba(24,34,14,.25)}
.jp-dlg ul{margin:5px 0 0;padding:0;list-style:none}
.jp-dlg li{margin:1px 0;padding-left:10px;text-indent:-10px}
.jp-dlg li:before{content:'·';margin-right:4px;color:#8a5a2b}
@keyframes jp-fade{0%{opacity:0}100%{opacity:1}}
.jp-menu .jp-swatches{display:flex;flex-wrap:wrap;gap:4px;padding:3px 7px 6px}
.jp-menu .jp-swatch{width:16px;height:16px;padding:0;border:2px solid #2c4416;box-shadow:1px 1px 0 rgba(24,34,14,.3);cursor:pointer}
.jp-menu .jp-swatch[data-active="true"]{outline:2px solid #7ac74f;outline-offset:1px}
.jp-menu .jp-swatch:focus-visible{outline:2px solid #7ac74f;outline-offset:1px}
@media (prefers-reduced-motion: reduce){
  .jp-pose-idle .jp-anim,.jp-pose-alert .jp-anim,.jp-pose-happy .jp-anim,.jp-pose-error .jp-anim,.jp-eyes,.jp-bubble-svg,.jp-anim{animation:none !important}
}
`;


    /* ------------------------------------------------------------------ *
     * 6b. The Stardew-style speech card + the host conversation
     * ------------------------------------------------------------------ */
    const HOST_API = "/api/junimo-pet";

    /* one line of recap, a few points behind a click. Deliberately NOT the
       emote bubble: the Junimo itself never talks, this is the little note it
       pins next to you. */
    /* Zpix 12px pixel font (SIL OFL 1.1), subset to GB2312 level 1 + ASCII.
       A glyph outside the subset falls back per-character to the system stack,
       so a rare character degrades instead of turning into a tofu box. */
    const FONT_FAMILY = 'JunimoPixel';
    const FONT_WOFF = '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';

    function ensureFont() {
      try {
        if (typeof document === 'undefined' || !document.head || typeof document.createElement !== 'function') return;
        if (typeof document.getElementById === 'function' && document.getElementById('jp-font-face')) return;
        const style = document.createElement('style');
        style.id = 'jp-font-face';
        style.textContent =
          "@font-face{font-family:'" + FONT_FAMILY + "';font-style:normal;font-weight:400;font-display:swap;" +
          "src:url(data:font/woff;base64," + FONT_WOFF + ") format('woff')}";
        document.head.appendChild(style);
      } catch (error) {
        /* no font face just means the fallback stack is used */
      }
    }

    /* Where to pin a floating box next to the pet. Candidates are tried in
       order and the first one that fits the viewport completely wins; if none
       fits, the first candidate is clamped so it stays on screen. */
    /* 摘要卡片专用：只在宠物上/下放，横向裁进屏幕。
       以前用 placeNear 的「整块放得下才用」规则：卡片宽 300 而宠物在右边，
       居中摆会超出右边 8px 内缩线 → 四个方向全判失败 → 掉进兜底分支，
       看起来就是「明明还有空隙却突然换位置」。 */
    /* 祝尼魔头顶挂着的东西：表情气泡（朝上时）和欢呼的星星。
       卡片摆到宠物的上方时得给它们留出空间，不然会糊在气泡/星星上。 */
    function decoBoxes(pet) {
      const out = [];
      if (typeof document === 'undefined' || !pet) return out;
      const els = document.querySelectorAll('.jp-bubble-svg, .jp-star');
      for (let i = 0; i < els.length; i += 1) {
        const r = els[i].getBoundingClientRect ? els[i].getBoundingClientRect() : null;
        if (!r || !r.width || !r.height) continue;
        out.push({ left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom });
      }
      return out;
    }

    function placeCardNear(pet, width, height, gap, avoid, deco) {
      const vw = window.innerWidth || 1024;
      const vh = window.innerHeight || 768;
      const g = gap == null ? 8 : gap;
      const clampX = (left) => Math.min(Math.max(0, left), Math.max(0, vw - width));
      const cx = pet.left + pet.width / 2 - width / 2;
      const below = pet.bottom + g;
      /* 头顶挂着气泡/星星时，上沿要退到它们上面去，否则卡片会糊在气泡上 */
      let ceiling = Infinity;
      if (deco) {
        for (let i = 0; i < deco.length; i += 1) {
          const d = deco[i];
          if (d.bottom <= pet.top + 4) ceiling = Math.min(ceiling, d.top);
        }
      }
      const above = Math.min(pet.top - g - height, ceiling - g - height);
      /* avoid：宠物被挤开之前的「家」。卡片别摆到那儿，否则宠物永远回不去。
         deco：头顶的气泡/星星，摆到上方时不能压住它们 */
      const hits = (top) => {
        const left = clampX(cx);
        if (avoid && left < avoid.right && avoid.left < left + width && top < avoid.bottom && avoid.top < top + height) {
          return true;
        }
        if (deco) {
          for (let i = 0; i < deco.length; i += 1) {
            const d = deco[i];
            if (left < d.right && d.left < left + width && top < d.bottom && d.top < top + height) return true;
          }
        }
        return false;
      };
      if (below + height <= vh && !hits(below)) return { left: clampX(cx), top: below, side: 'down' };
      if (above >= 0 && !hits(above)) return { left: clampX(cx), top: above, side: 'up' };
      if (below + height <= vh) return { left: clampX(cx), top: below, side: 'down' };
      if (above >= 0) return { left: clampX(cx), top: above, side: 'up' };
      /* 上下都放不下（屏幕比卡片还矮）：挑空间大的一侧，贴边 */
      if (pet.bottom > vh - pet.top) return { left: clampX(cx), top: Math.max(0, vh - height), side: 'down' };
      return { left: clampX(cx), top: 0, side: 'up' };
    }

    /* 宠物围着卡片落位：卡片是锚点，宠物挑一侧站好。
       优先卡片上方（气泡朝上），上方放不下宠物+气泡就退到下方（气泡朝下），
       上下都不行才站到侧面。 */
    function placePetNearCard(card, size, bubbleH) {
      const vw = window.innerWidth || 1024;
      const vh = window.innerHeight || 768;
      const gap = 8;
      const m = 4;
      const clampX = (x) => Math.min(Math.max(m, x), Math.max(m, vw - size - m));
      const clampY = (y) => Math.min(Math.max(m, y), Math.max(m, vh - size - m));
      const cx = card.left + card.width / 2 - size / 2;
      const fitsAbove = card.top - gap - size - bubbleH >= 0;
      const fitsBelow = card.bottom + gap + size + bubbleH <= vh;
      if (fitsAbove) return { x: clampX(cx), y: Math.max(m, card.top - gap - size), side: 'up' };
      if (fitsBelow) return { x: clampX(cx), y: Math.min(vh - size - m, card.bottom + gap), side: 'down' };
      const midY = clampY(card.top + card.height / 2 - size / 2);
      if (card.left - gap - size >= m) return { x: card.left - gap - size, y: midY, side: 'left' };
      if (card.right + gap + size <= vw - m) return { x: card.right + gap, y: midY, side: 'right' };
      return { x: clampX(cx), y: Math.max(m, Math.min(vh - size - m, card.top - gap - size)), side: 'up' };
    }

    function placeNear(rect, width, height, order, gap) {
      const vw = window.innerWidth || 1024;
      const vh = window.innerHeight || 768;
      const pad = 8;
      const g = gap == null ? 8 : gap;
      const cx = rect.left + rect.width / 2 - width / 2;
      const cy = rect.top + rect.height / 2 - height / 2;
      const candidates = {
        down: { left: cx, top: rect.bottom + g },
        up: { left: cx, top: rect.top - height - g },
        right: { left: rect.right + g, top: cy },
        left: { left: rect.left - width - g, top: cy },
      };
      const fits = (p) =>
        p.left >= pad && p.top >= pad && p.left + width <= vw - pad && p.top + height <= vh - pad;
      for (const key of order) {
        const p = candidates[key];
        if (p && fits(p)) return { left: p.left, top: p.top, side: key };
      }
      const fallback = candidates[order[0]] || candidates.down;
      return {
        left: Math.min(Math.max(pad, fallback.left), Math.max(pad, vw - pad - width)),
        top: Math.min(Math.max(pad, fallback.top), Math.max(pad, vh - pad - height)),
        side: order[0] || 'down',
      };
    }

    /* one line of recap, a few points behind a click. Deliberately NOT the
       emote bubble: the Junimo never talks, this is the little note it pins
       next to you. Pinned for a while when it first appears, then it only
       shows while the pointer is on the pet. */
    function Dialog({ title, line, points, open, onToggle, onClose, style, fontPx, visible, refEl, kind, pager, cardSize, onResizeStart, dragGuard, drag, moving, onMenu }) {
      const items = Array.isArray(points) ? points : [];
      const fixW = cardSize && cardSize.w > 0 ? cardSize.w : 0;
      const fixH = cardSize && cardSize.h > 0 ? cardSize.h : 0;
      const grips =
        kind === 'recap' && open && typeof onResizeStart === 'function'
          ? ['n', 'e', 's', 'w'].map((dir) =>
              h('span', {
                key: 'g' + dir,
                className: 'jp-dlg-grip jp-dlg-grip-' + dir,
                'data-jp-grip': dir,
                onPointerDown: onResizeStart(dir),
              }),
            )
          : null;
      const [copied, setCopied] = React.useState(false);
      /* 只有 AI 播报的摘要给复制按钮；审批、卡住、表情这些提醒不给 */
      const canCopy = kind === 'recap' && Boolean(String(line == null ? '' : line).trim() || items.length);
      /* 翻页在卡片里面：标题右边、复制按钮左边的三个小格子 */
      const pagerNode =
        pager && pager.total > 1
          ? h(
              'div',
              { className: 'jp-pager', 'data-jp-pager': '' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'jp-pager-btn',
                  'data-jp-prev': '',
                  'aria-label': '上一条摘要',
                  disabled: pager.index >= pager.total - 1,
                  onPointerDown: (e) => e.stopPropagation(),
                  onClick: (e) => {
                    e.stopPropagation();
                    pager.onPrev();
                  },
                },
                null,
              ),
              /* 页码按时间顺序：1 = 最早的一条，数字越大越新（最新的一条 = total） */
              h('span', { className: 'jp-pager-count' }, pager.total - pager.index + '/' + pager.total),
              h(
                'button',
                {
                  type: 'button',
                  className: 'jp-pager-btn',
                  'data-jp-next': '',
                  'data-fresh': pager.fresh ? '' : undefined,
                  'aria-label': '下一条摘要',
                  disabled: pager.index <= 0,
                  onPointerDown: (e) => e.stopPropagation(),
                  onClick: (e) => {
                    e.stopPropagation();
                    pager.onNext();
                  },
                },
                null,
              ),
            )
          : null;
      return h(
        'div',
        {
          className:
            'jp-dlg' +
            (canCopy ? ' jp-dlg-has-copy' : '') +
            (visible ? '' : ' jp-dlg-hidden') +
            (moving ? ' jp-dlg-moving' : ''),
          ref: refEl,
          'data-junimo-dialog': '',
          role: 'status',
          style: Object.assign(
            { fontSize: fontPx + 'px' },
            style || {},
            fixW ? { width: fixW + 'px', maxWidth: 'none' } : null,
            fixH && open ? { height: fixH + 'px' } : null,
          ),
          onPointerDown: (e) => {
            e.stopPropagation();
            if (drag && drag.onPointerDown) drag.onPointerDown(e);
          },
          onPointerMove: (e) => {
            if (drag && drag.onPointerMove) drag.onPointerMove(e);
          },
          onPointerUp: (e) => {
            if (drag && drag.onPointerUp) drag.onPointerUp(e);
          },
          onPointerCancel: (e) => {
            if (drag && drag.onPointerUp) drag.onPointerUp(e);
          },
          onContextMenu: (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (onMenu) onMenu(e);
          },
          onClick: (e) => {
            /* 刚拖完边松手的那一次点击不算折叠（只吞掉这一下） */
            if (dragGuard && dragGuard.current) {
              dragGuard.current = false;
              return;
            }
            const hit = e.target && e.target.closest;
            if (
              hit &&
              (e.target.closest('[data-jp-close]') ||
                e.target.closest('[data-jp-copy]') ||
                e.target.closest('[data-jp-pager]') ||
                e.target.closest('[data-jp-grip]'))
            )
              return;
            onToggle();
          },
        },
        grips,
        /* 标题 + 按钮固定在卡片顶上，不跟着内容滚 */
        h(
          'div',
          { className: 'jp-dlg-head' },
          title ? h('div', { className: 'jp-dlg-title' }, title) : null,
          h(
            'div',
            { className: 'jp-dlg-acts' },
            pagerNode,
          canCopy
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'jp-dlg-copy' + (copied ? ' jp-dlg-copy-done' : ''),
                  'data-jp-copy': '',
                  'aria-label': copied ? '已复制' : '复制为 Markdown',
                  title: copied ? '已复制' : '复制为 Markdown',
                  onPointerDown: (e) => e.stopPropagation(),
                  onClick: (e) => {
                    e.stopPropagation();
                    copyText(recapText(line, items, title)).then((ok) => {
                      if (!ok) return;
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 1200);
                    });
                  },
                },
                copied
                  ? h(
                      'svg',
                      { viewBox: '0 0 8 8', width: '10', height: '10', 'aria-hidden': 'true', focusable: 'false' },
                      h('path', {
                        d: 'M1.4 4.2 3.2 6 6.6 1.8',
                        fill: 'none',
                        stroke: 'currentColor',
                        'stroke-width': '1.4',
                        'stroke-linecap': 'square',
                      }),
                    )
                  : h(
                      'svg',
                      { viewBox: '0 0 8 8', width: '10', height: '10', 'aria-hidden': 'true', focusable: 'false' },
                      h('path', {
                        d: 'M3 1.6 H6.4 V4.6',
                        fill: 'none',
                        stroke: 'currentColor',
                        'stroke-width': '1.1',
                      }),
                      h('path', {
                        d: 'M1.6 3.2 H4.8 V6.4 H1.6 Z',
                        fill: 'none',
                        stroke: 'currentColor',
                        'stroke-width': '1.1',
                      }),
                    ),
              )
            : null,
            h(
              'button',
              {
                type: 'button',
                className: 'jp-dlg-x',
              'data-jp-close': '',
              'aria-label': '关闭',
              /* stop both the click and the pointerdown: the latter would
                 otherwise bubble to the pet and re-pin the card we just closed */
              onPointerDown: (e) => e.stopPropagation(),
              onClick: (e) => {
                e.stopPropagation();
                onClose();
              },
            },
              '×',
            ),
          ),
        ),
        /* 只有正文和要点进滚动区 */
        h(
          'div',
          { className: 'jp-dlg-body' },
          h('div', { className: 'jp-dlg-line' }, line),
          open && items.length ? h('ul', null, items.map((p, i) => h('li', { key: i }, p))) : null,
        ),
      );
    }

    /* 副卡片：提醒卡片（审批 / 卡住 / 回复完成）和对话卡片（模型写的）。
       它们不拖不缩放，位置由布局裁决排开：避让摘要卡片、宠物和彼此 */
    function ExtraCard({ kind, title, line, style, fontPx, refEl, onClose }) {
      return h(
        'div',
        {
          className: 'jp-dlg jp-dlg-extra jp-dlg-extra-' + (kind || 'alert'),
          style: Object.assign({ fontSize: fontPx + 'px' }, style),
          ref: refEl,
          'data-jp-extra': kind || 'alert',
          onPointerDown: (event) => event.stopPropagation(),
        },
        h(
          'div',
          { className: 'jp-dlg-head' },
          title ? h('div', { className: 'jp-dlg-title' }, title) : null,
          h(
            'div',
            { className: 'jp-dlg-acts' },
            h(
              'button',
              {
                type: 'button',
                className: 'jp-dlg-x',
                'data-jp-close': '',
                'aria-label': '关闭',
                title: '关闭',
                onPointerDown: (event) => event.stopPropagation(),
                onClick: (event) => {
                  event.stopPropagation();
                  if (typeof onClose === 'function') onClose();
                },
              },
              '×',
            ),
          ),
        ),
        h('div', { className: 'jp-dlg-body' }, h('div', { className: 'jp-dlg-line' }, line || '')),
      );
    }

    /* session ids reach the browser in two shapes (bare uuid and
       "session-<uuid>"); ask with the one we have and fall back to the other. */
    function idVariants(sessionId) {
      const raw = String(sessionId || '').trim();
      if (!raw) return [];
      if (raw.startsWith('session-')) return [raw, raw.slice('session-'.length)];
      return [raw, 'session-' + raw];
    }

    function postSummary(sessionId, title, provider, model, signal) {
      if (typeof fetch !== 'function') return Promise.resolve(null);
      const stopped = () => Boolean(activeSummary && activeSummary.stopped);
      let request;
      try {
        request = fetch(HOST_API + '/summary', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId, title: title || '', provider, model }),
          signal: signal || undefined,
        });
      } catch (error) {
        return Promise.resolve(null);
      }
      if (!request || typeof request.then !== 'function') return Promise.resolve(null);
      return request
        .then((res) => (res && res.ok ? res.json() : null))
        .then((data) => data || null)
        .catch((error) => {
          /* 把"为什么没结果"带回去，别让界面一直停在等待中 */
          const aborted = Boolean(signal && signal.aborted);
          return {
            ok: false,
            reason: aborted ? (stopped() ? 'stopped' : 'timeout') : 'network',
            message: String((error && error.message) || 'request failed'),
            line: '',
            points: [],
          };
        });
    }

    /* 组件挂载时注册，失败原因才能显示到界面上 */
    let onRecapError = null;

    /* 正在跑的那一次摘要请求（菜单里能停下它）、上一次的参数（能重试） */
    let activeSummary = null;
    let lastSummaryArgs = null;
    let stopRecap = null;
    let retryRecap = null;
    let startRecap = null;

    function askSummary(sessionId, title, provider, model) {
      const variants = idVariants(sessionId);
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const mine = { controller, sessionId, at: Date.now(), stopped: false };
      activeSummary = mine;
      /* 比宿主多留 30 秒：宿主的 120 秒超时会带着原因回来，
         客户端先超时的话就拿不到那句话了 */
      const timer = controller
        ? window.setTimeout(() => {
            if (activeSummary === mine) mine.timedOut = true;
            try {
              controller.abort();
            } catch (error) {
              /* ignore */
            }
          }, 150000)
        : null;
      const settle = () => {
        if (timer) window.clearTimeout(timer);
        if (activeSummary === mine) activeSummary = null;
      };
      const attempt = (index) => {
        if (index >= variants.length) return Promise.resolve(null);
        return postSummary(variants[index], title, provider, model, controller ? controller.signal : undefined).then((data) => {
          if (!data) return null;
          if (data.ok && data.line) {
            return {
              line: String(data.line),
              points: Array.isArray(data.points) ? data.points : [],
              title: typeof data.title === 'string' ? data.title : '',
            };
          }
          if (data.reason === 'no-transcript') return attempt(index + 1);
          /* the reason reaches the console only: the pet never talks about
             errors, it just stays quiet */
          console.warn('[junimo-pet] recap failed:', data.reason, data.message);
          /* 静默失败太坑人：原因交给组件，菜单里会显示一行 */
          if (typeof onRecapError === 'function') {
            onRecapError({ at: Date.now(), reason: String(data.reason || 'error'), message: String(data.message || '') });
          }
          return null;
        });
      };
      return attempt(0).then(
        (result) => {
          settle();
          return result;
        },
        (error) => {
          settle();
          throw error;
        },
      );
    }

        /* ---- "stuck" is measured, never guessed ----------------------------
           A turn is stuck when its transcript has not grown for STALL_MS while
           the session still reports running. The number comes from the host,
           per session; without it nothing is claimed at all. */
        const activityById = new Map();
        const STALL_MS = 240000;
        let stalledId = null;
        let lastStallNudge = 0;

    /* The one honest signal for "stuck": how long ago the running session's
       transcript last grew. The browser cannot read it, so the host answers.
       The reply is matched by session id, never by arrival order. */
    function probeStaleness(ids, onData) {
      if (!ids || !ids.length) {
        /* 一个在跑的都没有：上一轮留下的静默时长作废，
           否则等下一个会话跑起来时，会拿旧记录报「卡住了」 */
        activityById.clear();
        return;
      }
      if (typeof fetch !== 'function') return;
      let request;
      try {
        request = fetch(HOST_API + '/activity', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessions: ids, stallMs: STALL_MS }),
        });
      } catch (error) {
        return;
      }
      if (!request || typeof request.then !== 'function') return;
      request
        .then((res) => (res && res.ok ? res.json() : null))
        .then((data) => {
          const map = data && data.sessions;
          if (!map || typeof map !== 'object') return;
          activityById.clear();
          Object.keys(map).forEach((id) => {
            const value = map[id];
            if (typeof value === 'number' && isFinite(value)) activityById.set(id, value);
          });
          if (typeof onData === 'function') onData();
        })
        .catch(() => {});
    }

    /* 「主动对话」开关归宿主管（工具注册在宿主那边），这里只负责读和写 */
    function loadEmoteTool() {
      if (typeof fetch !== 'function') return Promise.resolve(false);
      let request;
      try {
        request = fetch(HOST_API + '/tool', { headers: { accept: 'application/json' } });
      } catch (error) {
        return Promise.resolve(false);
      }
      if (!request || typeof request.then !== 'function') return Promise.resolve(false);
      return request
        .then((res) => (res && res.ok ? res.json() : null))
        .then((data) => Boolean(data && data.emote === true))
        .catch(() => false);
    }

    function saveEmoteTool(on) {
      if (typeof fetch !== 'function') return Promise.resolve(false);
      let request;
      try {
        request = fetch(HOST_API + '/tool', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ emote: Boolean(on) }),
        });
      } catch (error) {
        return Promise.resolve(false);
      }
      if (!request || typeof request.then !== 'function') return Promise.resolve(false);
      return request
        .then((res) => (res && res.ok ? res.json() : null))
        .then((data) => Boolean(data && data.emote === true))
        .catch(() => Boolean(on));
    }

    /* the model catalogue, straight from the host (no request is made until
       the menu is actually open) */
    let modelsCache = null;
    function loadModels() {
      if (modelsCache) return Promise.resolve(modelsCache);
      if (typeof fetch !== 'function') return Promise.resolve([]);
      let request;
      try {
        request = fetch(HOST_API + '/models', { headers: { accept: 'application/json' } });
      } catch (error) {
        return Promise.resolve([]);
      }
      if (!request || typeof request.then !== 'function') return Promise.resolve([]);
      /* a stalled or refused request must never leave the picker spinning */
      const guard = window.setTimeout(() => {
        if (!modelsCache) modelsCache = [];
      }, 6000);
      return request
        .then((res) => {
          if (res && (res.status === 401 || res.status === 403)) return null;
          return res && res.ok ? res.json() : null;
        })
        .then((data) => {
          const list = data && Array.isArray(data.models) ? data.models : [];
          modelsCache = list.filter((m) => m && m.provider && m.model);
          return modelsCache;
        })
        .catch((error) => {
          console.warn('[junimo-pet] model list failed:', error && error.message);
          modelsCache = [];
          return modelsCache;
        })
        .then((value) => {
          window.clearTimeout(guard);
          return value;
        });
    }

    function modelLabel(item) {
      if (!item) return '';
      const provider = item.providerLabel || item.provider || '';
      return provider ? provider + ' / ' + item.label : item.label;
    }

    /* commands the agent pushes through the junimo_emote tool */
    function pollCommands(since, onCommand) {
      if (typeof fetch !== 'function') return Promise.resolve(since);
      let request;
      try {
        request = fetch(HOST_API + '/commands?since=' + since);
      } catch (error) {
        return Promise.resolve(since);
      }
      if (!request || typeof request.then !== 'function') return Promise.resolve(since);
      return request
        .then((res) => (res && res.ok ? res.json() : null))
        .then((data) => {
          if (!data || !data.ok) return since;
          for (const item of data.items || []) {
            try {
              onCommand(item);
            } catch (error) {
              /* one bad command must not stop the rest */
            }
          }
          return typeof data.seq === 'number' ? data.seq : since;
        })
        .catch(() => since);
    }

    /* ------------------------------------------------------------------ *
     * 7. The pet component
     * ------------------------------------------------------------------ */
    /* One emote at a time, with an optional sticky mode (an approval that is
       still waiting should not time out). */
    function createEmoter(store) {
      let timer = null;
      const stop = () => {
        if (timer) {
          window.clearTimeout(timer);
          timer = null;
        }
      };
      return {
        show(id, options) {
          const opt = options || {};
          stop();
          store.set({ emote: { id, at: Date.now() } });
          if (opt.sticky) return;
          timer = window.setTimeout(() => {
            timer = null;
            const current = store.get();
            const pose =
              current.pose === 'happy' || current.pose === 'error'
                ? current.pending > 0
                  ? 'alert'
                  : 'idle'
                : current.pose;
            store.set({ emote: null, pose });
          }, opt.ttl || 4000);
        },
        clear() {
          stop();
          if (store.get().emote) store.set({ emote: null });
        },
        dispose: stop,
      };
    }

    /* 卡片锚点：漫游时摘要卡片冻在这个位置，测试也读它
       （名字带 Probe，别和 Pet 里的 cardAnchor 状态撞上） */
    const cardAnchorProbe = { current: null };
    /* 宠物组件里定义的「能不能点到」自愈函数，测试钩子要用 */
    const reachProbe = { current: null };

    function createPet(store, getCopy, emoter, playSprite) {
      function Pet() {
        const [state, setState] = React.useState(store.get());
        React.useEffect(() => store.subscribe(setState), []);

        const [menuOpen, setMenuOpen] = React.useState(false);

        /* declared before every effect that references them */
        const [pickerOpen, setPickerOpen] = React.useState(false);
        /* 从「AI 播报」那一行打开选择器时，选完要顺手把播报打开；
           从「模型」那一行打开时只选模型，不动播报开关 */
        const [pickerIntent, setPickerIntent] = React.useState('model');
        const [models, setModels] = React.useState([]);
        const [modelsLoading, setModelsLoading] = React.useState(false);
        const drag = React.useRef(null);
        const clickStep = React.useRef(0);

        const prefs = state.prefs;
        const size = prefs.size;
        const copy = getCopy();

        /* ---- 动作层：按 95ms 一帧推进当前动作集 ---- */
        const sprite = state.sprite || { name: 'hop', mirror: false, seq: 0 };
        const [hover, setHover] = React.useState(false);
        /* 漫游时卡片冻住用的锚点、用户手动摆过的卡片位置、正在拖宠物、正在归位 */
        const roamAnchor = React.useRef(null);
        const [cardPos, setCardPos] = React.useState(null);
        /* 定时器回调里要看最新的卡片位置，不能靠闭包里的旧值 */
        const cardPosRef = React.useRef(null);
        cardPosRef.current = cardPos;

        /* 渲染时把卡片盒子记下来，漫游循环要用它当障碍物 */
        const cardBoxRef = React.useRef(null);
        const [dragging, setDragging] = React.useState(false);
        const [cardBox, setCardBox] = React.useState({ w: 0, h: 0 });
        const [returning, setReturning] = React.useState(false);
        /* 被卡片挤开之前的位置：卡片缩回去之后要回到这儿 */
        const homePet = React.useRef(null);
        /* 家的位置：回原位之后仍然有效，用来约束卡片别摆回家上 */
        const homeSpot = React.useRef(null);
        /* 被布局裁决挪开时给一小段过渡，别硬跳 */
        const [yielding, setYielding] = React.useState(false);
        const yieldTimer = React.useRef(0);
        const yieldFlash = () => {
          setYielding(true);
          window.clearTimeout(yieldTimer.current);
          yieldTimer.current = window.setTimeout(() => setYielding(false), 240);
        };

        /* ---- 漫游：全屏范围，一段方向走 3–9 步，永不越界 ---- */
        const roamRef = React.useRef({ dir: 'down', remain: 0 });
        const roamSavedAt = React.useRef(0);
        /* 漫游途中的「站住做个动作」：朝上不做（背对观众），40 秒内最多一次 */
        const roamIdleAt = React.useRef(0);
        /* 做动作的这段时间原地不动：动作占几拍就停几拍，做完接着走 */
        const roamPauseUntil = React.useRef(0);
        const tryRoamIdle = (dir, rand) => {
          const roll = typeof rand === 'function' ? rand : Math.random;
          if (dir === 'up') return false;
          if (Date.now() - roamIdleAt.current < ROAM_IDLE_GAP_MS) return false;
          if (roll() >= ROAM_IDLE_CHANCE) return false;
          const name = roll() < 0.5 ? 'idleStretch' : 'idleCheer';
          const spec = ANIM_SETS[name] || { frames: ['x'], ms: FRAME_MS, loops: 1 };
          roamIdleAt.current = Date.now();
          roamPauseUntil.current = Date.now() + spec.frames.length * spec.ms * (spec.loops || 1) + FRAME_MS;
          playSprite(name, dir === 'left');
          return true;
        };
        roamIdleProbe = {
          try: tryRoamIdle,
          reset: () => {
            roamIdleAt.current = 0;
          },
          pauseLeft: () => Math.max(0, roamPauseUntil.current - Date.now()),
          gap: ROAM_IDLE_GAP_MS,
          chance: ROAM_IDLE_CHANCE,
        };
        React.useEffect(() => {
          if (!prefs.roam || prefs.still) return undefined;
          const STEP = 20;
          const STEP_MS = 8 * FRAME_MS;
          const CAT = { up: 'V', down: 'V', left: 'H', right: 'H' };
          const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
          const tick = () => {
            const cur = store.get();
            const now = cur.prefs;
            /* 提醒卡片在场时先别动：卡片跟着宠物走，动了会晃 */
            if (cur.dialog && cur.dialog.kind === 'alert') return;
            if (hover) return;
            /* 正在做动作：站住别滑，不然像在地板上擦过去 */
            if (Date.now() < roamPauseUntil.current) return;
            if (now.x == null || now.y == null) return;
            const m = 4;
            const maxX = Math.max(m, window.innerWidth - now.size - m);
            const maxY = Math.max(m, window.innerHeight - now.size - m);
            const at = (d, x, y) => ({
              x: x + (d === 'left' ? -STEP : d === 'right' ? STEP : 0),
              y: y + (d === 'up' ? -STEP : d === 'down' ? STEP : 0),
            });
            /* 卡片、副卡片、便签面板都是障碍：宠物不能走进去，跟不能出屏幕一样 */
            const obstacles = roamObstacles();
            const blocked = (v) => {
              if (!obstacles.length) return false;
              const box = boxOf(v.x, v.y, now.size);
              return obstacles.some((item) => overlaps(box, item));
            };
            const inside = (v) => v.x >= m && v.y >= m && v.x <= maxX && v.y <= maxY && !blocked(v);
            let dir = roamRef.current.dir;
            let next = at(dir, now.x, now.y);
            if (roamRef.current.remain <= 0 || !inside(next)) {
              const pool = Object.keys(CAT).filter((d) => d !== dir && OPP[dir] !== d);
              let picked = '';
              for (let i = 0; i < 12 && !picked; i += 1) {
                const cand = pool[Math.floor(Math.random() * pool.length)];
                if (inside(at(cand, now.x, now.y))) picked = cand;
              }
              /* 剩下的方向全被挡住（角落、屏幕太窄）：允许掉头，再不行就挑
                 空间最大的那个方向，免得一直撞墙、位置卡住 */
              if (!picked) {
                const any = Object.keys(CAT).filter((d) => inside(at(d, now.x, now.y)));
                if (any.length) picked = any[Math.floor(Math.random() * any.length)];
              }
              if (!picked) {
                let best = '';
                let bestRoom = 0;
                for (const d of Object.keys(CAT)) {
                  const room =
                    d === 'left' ? now.x - m : d === 'right' ? maxX - now.x : d === 'up' ? now.y - m : maxY - now.y;
                  if (room > bestRoom) {
                    bestRoom = room;
                    best = d;
                  }
                }
                if (!best || bestRoom < 1) return;
                picked = best;
              }
              dir = picked;
              roamRef.current.dir = dir;
              roamRef.current.remain = 3 + Math.floor(Math.random() * 7);
              /* 转个方向的时候顺势站住做个动作，做完继续走 */
              if (tryRoamIdle(dir)) return;
              next = at(dir, now.x, now.y);
            }
            roamRef.current.remain -= 1;
            const set = Object.assign({}, now, { x: next.x, y: next.y });
            const want = dir === 'up' ? 'backhop' : dir === 'down' ? 'hop' : 'right';
            const moving = !ONE_SHOT[cur.sprite && cur.sprite.name];
            const patch = { prefs: set };
            if (moving) patch.sprite = { name: want, mirror: dir === 'left', seq: cur.sprite ? cur.sprite.seq : 0 };
            /* 漫游真的把宠物走动了，就不再记「被挤开前的位置」 */
            homePet.current = null;
            store.set(patch);
            /* 位置每 760ms 就变一次，没必要每步都写盘：两秒存一次就够 */
            if (Date.now() - roamSavedAt.current > 2000) {
              roamSavedAt.current = Date.now();
              savePrefs(set);
            }
          };
          const id = window.setInterval(tick, STEP_MS);
          return () => window.clearInterval(id);
        }, [prefs.roam, prefs.still, size, hover]);

        /* keep the pet inside the viewport after a resize */
        React.useEffect(() => {
          const clamp = () => {
            const current = store.get().prefs;
            if (current.x == null || current.y == null) return;
            const maxX = Math.max(0, window.innerWidth - current.size - 4);
            const maxY = Math.max(0, window.innerHeight - current.size - 4);
            const nextX = Math.min(Math.max(0, current.x), maxX);
            const nextY = Math.min(Math.max(0, current.y), maxY);
            if (nextX !== current.x || nextY !== current.y) {
              const next = Object.assign({}, current, { x: nextX, y: nextY });
              savePrefs(next);
              store.set({ prefs: next });
            }
          };
          window.addEventListener('resize', clamp);
          return () => window.removeEventListener('resize', clamp);
        }, []);

        /* unlock WebAudio on the first real user gesture */
        React.useEffect(() => {
          const unlock = () => Voice.unlock();
          window.addEventListener('pointerdown', unlock, { once: true, capture: true });
          window.addEventListener('keydown', unlock, { once: true, capture: true });
          return () => {
            window.removeEventListener('pointerdown', unlock, true);
            window.removeEventListener('keydown', unlock, true);
          };
        }, []);

        React.useEffect(() => {
          if (!menuOpen) return undefined;
          /* capture-phase close must not eat clicks on the menu itself */
          const onDown = (event) => {
            const target = event.target;
            if (!target || typeof target.closest !== 'function') return setMenuOpen(false);
            if (target.closest('[data-junimo-menu]')) return;
            /* the model picker is a sibling, not a child: clicking it must not
               close the menu under the user's finger */
            if (target.closest('[data-junimo-picker]')) return;
            if (target.closest('[data-junimo-note]')) return;
            setMenuOpen(false);
          };
          const onKey = (event) => {
            if (event.key === 'Escape') setMenuOpen(false);
          };
          window.addEventListener('pointerdown', onDown, true);
          window.addEventListener('keydown', onKey, true);
          return () => {
            window.removeEventListener('pointerdown', onDown, true);
            window.removeEventListener('keydown', onKey, true);
          };
        }, [menuOpen, pickerOpen, models.length]);

        /* 卡片位置存进 prefs：重启后卡片留在原处，宠物自己过来 */
        const rememberCardPos = (posOverride) => {
          const pos = posOverride || cardShown();
          if (!pos) return;
          const cur = store.get().prefs;
          if (cur.cardLeft === pos.left && cur.cardTop === pos.top) return;
          const next = Object.assign({}, cur, { cardLeft: pos.left, cardTop: pos.top });
          savePrefs(next);
          store.set({ prefs: next });
        };

        /* 自动摆放也会改卡片位置：防抖后落盘，重启才能回到「上次待的地方」 */
        const cardSaveTimer = React.useRef(0);
        const queueCardPos = (pos) => {
          if (!pos || cardPosRef.current) return;
          if (cardSaveTimer.current) window.clearTimeout(cardSaveTimer.current);
          cardSaveTimer.current = window.setTimeout(() => {
            cardSaveTimer.current = 0;
            /* 这 600ms 里用户可能已经把卡片拖走了：以最新状态为准 */
            if (cardPosRef.current) return;
            rememberCardPos(pos);
          }, 600);
        };

        const patchPrefs = (patch, persist) => {
          const next = Object.assign({}, store.get().prefs, patch);
          if (persist !== false) savePrefs(next);
          store.set({ prefs: next });
        };

        const showEmote = (id, options) => emoter.show(id, options);

        React.useEffect(() => {
          const stop = () => {
            drag.current = null;
          };
          window.addEventListener('blur', stop);
          document.addEventListener('visibilitychange', stop);
          return () => {
            window.removeEventListener('blur', stop);
            document.removeEventListener('visibilitychange', stop);
          };
        }, []);

        const onPointerDown = (event) => {
          if (event.button != null && event.button !== 0) return;
          const current = store.get().prefs;
          const rect = event.currentTarget.getBoundingClientRect();
          setDragging(true);
          drag.current = {
            dx: event.clientX - rect.left,
            dy: event.clientY - rect.top,
            moved: false,
            startX: event.clientX,
            startY: event.clientY,
          };
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch (error) {
            /* ignore */
          }
          if (current.x == null || current.y == null) {
            patchPrefs({ x: rect.left, y: rect.top });
          }
        };

        const onPointerMove = (event) => {
          const info = drag.current;
          if (!info) return;
          const moved = Math.abs(event.clientX - info.startX) + Math.abs(event.clientY - info.startY) > 4;
          if (!moved && !info.moved) return;
          /* 用户真的拖动宠物了：忘掉「被挤开前的位置」，别再自动归位 */
          homePet.current = null;
          homeSpot.current = null;
          info.moved = true;
          const cur = store.get().prefs;
          const vw = window.innerWidth || 1024;
          const vh = window.innerHeight || 768;
          const nx = clampIn(event.clientX - info.dx, 0, Math.max(0, vw - cur.size));
          const ny = clampIn(event.clientY - info.dy, 0, Math.max(0, vh - cur.size));
          if (!cur.roam || cur.still) {
            /* 漫游关着、或者开着「静止」：拖宠物，卡片按同样的位移跟着走
               （静止时即使之前开着漫游，宠物也是钉住的，该连在一起） */
            const card = cardShown();
            if (card) {
              const dx = cur.x == null ? 0 : nx - cur.x;
              const dy = cur.y == null ? 0 : ny - cur.y;
              const cw = cardBox.w || 300;
              const ch = cardBox.h || 120;
              const nextCard = {
                left: clampIn(card.left + dx, 0, Math.max(0, vw - cw)),
                top: clampIn(card.top + dy, 0, Math.max(0, vh - ch)),
              };
              const petBox = boxOf(nx, ny, cur.size);
              const cardNext = {
                left: nextCard.left,
                top: nextCard.top,
                width: cw,
                height: ch,
                right: nextCard.left + cw,
                bottom: nextCard.top + ch,
              };
              if (overlaps(petBox, cardNext)) {
                const moved = pushOut(cardNext, petBox, ['down', 'up', 'right', 'left']);
                if (moved) {
                  nextCard.left = moved.left;
                  nextCard.top = moved.top;
                }
              }
              info.card = { left: Math.round(nextCard.left), top: Math.round(nextCard.top) };
              setCardPos({ left: info.card.left, top: info.card.top });
            }
          }
          /* dragging is a hot path: update state only, write to disk on release */
          patchPrefs({ x: nx, y: ny }, false);
        };

        /* 拖动收尾：正常 pointerup 之外，pointercancel、窗口失焦、以及
           指针被窗口拖动吞掉时也要结束拖动，否则宠物会卡在「正在拖」的状态 */
        const endDrag = () => {
          drag.current = null;
          setDragging(false);
        };

        const onPointerUp = (event) => {
          const info = drag.current;
          drag.current = null;
          setDragging(false);
          if (info && info.moved) window.setTimeout(ensureReachable, 0);
          try {
            event.currentTarget.releasePointerCapture(event.pointerId);
          } catch (error) {
            /* ignore */
          }
          if (!info) return;
          savePrefs(store.get().prefs);
          if (info.moved) {
            rememberCardPos(info.card);
            return;
          }
          /* a click (not a drag) pins the recap card again until it is dismissed */
          if (dlg) pin(12000);
          if (!store.get().prefs.muted) Voice.play('hello');
          const poke = ['happy', 'note', 'heart', 'question', 'blush', 'sleep', 'alert', 'x', 'pause', 'sad', 'angry', 'game'];
          showEmote(poke[clickStep.current % poke.length], { ttl: 2400 });
          clickStep.current += 1;
        };

        const onContextMenu = (event) => {
          event.preventDefault();
          menuAnchor.current = { x: event.clientX || 0, y: event.clientY || 0 };
          setMenuOpen((open) => !open);
        };

        const onKeyDown = (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          if (!store.get().prefs.muted) Voice.play('hello');
          showEmote('note', { ttl: 2400 });
        };

        const rootRef = React.useRef(null);
        /* 副卡片（提醒 / 对话）的位置和 DOM 引用 */
        const [extraPos, setExtraPos] = React.useState({});
        const extraRefs = React.useRef({});
        const menuRef = React.useRef(null);
        const pickerRef = React.useRef(null);
        const dlgRef = React.useRef(null);
        const [menuPos, setMenuPos] = React.useState(null);
        /* 菜单弹在右键的位置，不是宠物身上 */
        const menuAnchor = React.useRef(null);
        const [pickerPos, setPickerPos] = React.useState(null);
        /* 不用惰性初始化：测试里的 React 垫片不会执行初始化函数 */
        const [noteOpen, setNoteOpenState] = React.useState(store.get().prefs.noteOpen === true);
        const setNoteOpen = (open) => {
          setNoteOpenState(open);
          markNoteOpen(open === true);
        };

        /* 把摘要失败的原因接进 store，菜单里能看到 */
        React.useEffect(() => {
          onRecapError = (info) => store.set({ recapError: info });
          return () => {
            onRecapError = null;
          };
        }, []);

        /* the catalogue is only fetched the first time the picker is opened */
        React.useEffect(() => {
          if (!pickerOpen) return;
          let alive = true;
          if (!modelsCache) setModelsLoading(true);
          loadModels().then((list) => {
            if (!alive) return;
            setModels(list);
            setModelsLoading(false);
          });
          return () => {
            alive = false;
          };
        }, [pickerOpen]);
        const [dlgPos, setDlgPos] = React.useState(null);
        const [dlgOpen, setDlgOpen] = React.useState(false);
        /* 摘要卡片自己记住的宽高（0 = 自适应内容）；拖四角时实时改 */
        const [cardSize, setCardSize] = React.useState({
          w: (prefs && prefs.cardW) || 0,
          h: (prefs && prefs.cardH) || 0,
        });
        const cardSizeRef = React.useRef(cardSize);
        cardSizeRef.current = cardSize;
        const dragGuard = React.useRef(false);

        const startCardResize = (corner) => (event) => {
          if (event.button != null && event.button !== 0) return;
          event.preventDefault();
          event.stopPropagation();
          const card = dlgRef.current;
          if (!card || typeof card.getBoundingClientRect !== 'function') return;
          const box = card.getBoundingClientRect();
          const startW = Math.round(box.width) || 260;
          const startH = Math.round(box.height) || 80;
          const sx = event.clientX;
          const sy = event.clientY;
          /* 拖左边/右边只改宽，拖上边/下边只改高 */
          const hasX = corner.indexOf('e') >= 0 || corner.indexOf('w') >= 0;
          const hasY = corner.indexOf('n') >= 0 || corner.indexOf('s') >= 0;
          dragGuard.current = true;
          const onMove = (e) => {
            const dx = e.clientX - sx;
            const dy = e.clientY - sy;
            setCardSize((prev) => {
              /* 只改被拖的那一轴：拖高时不要顺手把自适应宽度锁成固定值 */
              const next = { w: prev.w, h: prev.h };
              if (hasX) next.w = Math.max(180, Math.min(560, Math.round(startW + (corner.indexOf('e') >= 0 ? dx : -dx))));
              if (hasY) next.h = Math.max(56, Math.min(520, Math.round(startH + (corner.indexOf('s') >= 0 ? dy : -dy))));
              return next;
            });
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            const size = cardSizeRef.current;
            const patch = {};
            if (hasX) patch.cardW = size.w;
            if (hasY) patch.cardH = size.h;
            patchPrefs(patch);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          window.addEventListener('pointercancel', onUp);
        };
        const hoverPrev = React.useRef(false);
        /* 鼠标移上来：停住、转回正面（素材没有侧面图，回正面就是停掉侧跳），
           然后挥个手，比干站着更有回应感 */
        React.useEffect(() => {
          if (hover && !hoverPrev.current && prefs.roam && !prefs.still && typeof playSprite === 'function') {
            playSprite('wave');
          }
          hoverPrev.current = hover;
        }, [hover]);
        const [tick, setTick] = React.useState(0);

        /* 一句话说清播报卡在哪一步，省得靠猜 */
        const recapStatus = () => {
          const hm = (ms) => {
            const d = new Date(ms);
            return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
          };
          if (state.recapError) {
            const e = state.recapError;
            const when = e.at ? hm(e.at) + ' ' : '';
            if (e.reason === 'stopped') return when + '上次已停止';
            return when + '上次失败 · ' + e.reason + (e.message ? ' · ' + String(e.message).slice(0, 50) : '');
          }
          if (state.traceAskAt) {
            const sec = Math.max(0, Math.round((Date.now() - state.traceAskAt) / 1000));
            return hm(state.traceAskAt) + ' 请求已发出，已等 ' + sec + ' 秒…';
          }
          return '';
        };

        /* 三种卡片，各是各的：
           摘要卡片（recap）要 AI 播报，是主卡片；提醒卡片（alert：审批、卡住、回复完成）
           不用 AI；对话卡片（talk）是模型通过 junimo_emote 带 note 写的，要 AI。
           AI 播报关掉时摘要和对话都不出现，提醒照常。 */
        const alertDlg = state.dialog;
        const talkDlg = state.talkCard;
        const seatId = state.seatId || latestRecapSession(state.recaps);
        /* 播报开关按会话算：全局 + 单会话例外 */
        const seatKey = seatId ? bareId(seatId) : '';
        const talkMap = prefs.talkBySession && typeof prefs.talkBySession === 'object' ? prefs.talkBySession : {};
        const aiOn = Boolean(talkOnFor(prefs, seatId) && prefs.aiProvider && prefs.aiModel);
        const seatBag = seatId && state.recaps ? state.recaps[seatId] : null;
        const seatRecap = recapEntry(state.recaps, seatId, seatBag ? seatBag.index : 0);
        const dlg =
          aiOn && seatRecap
            ? {
                title: seatRecap.entry.title,
                line: seatRecap.entry.line,
                points: seatRecap.entry.points,
                at: seatRecap.entry.at,
                kind: 'recap',
              }
            : null;
        const dlgKind = dlg ? dlg.kind : '';
        /* 摘要卡片翻页时内容变了但卡片还是那张，key 不能跟着内容变，
           否则位置会被重置（表现为「翻页卡片乱跑」） */
        const dlgKey = dlg ? 'recap' : 0;
        /* 副卡片：提醒在前、对话在后，按这个顺序占位置 */
        /* 有 ttl 的卡片（对话卡片、回复完成卡片）到点自己收掉；
           审批/卡住那种靠状态变化收掉的卡片不带 ttl，一直留到状态变了为止 */
        const cardAlive = (card) => Boolean(card) && (!card.ttl || Date.now() - (card.at || 0) < card.ttl);
        const extras = [];
        if (cardAlive(alertDlg)) extras.push({ key: 'alert', kind: 'alert', card: alertDlg });
        if (aiOn && cardAlive(talkDlg)) extras.push({ key: 'talk', kind: 'talk', card: talkDlg });

        /* 同一个会话里往回翻之前几轮的摘要 */
        const shiftRecap = (delta) => {
          const now = store.get();
          const id = now.seatId || latestRecapSession(now.recaps);
          const bag = id && now.recaps ? now.recaps[id] : null;
          if (!bag || !Array.isArray(bag.list) || !bag.list.length) return;
          const current = bag.index || 0;
          const next = Math.min(Math.max(0, current + delta), bag.list.length - 1);
          if (next === current) return;
          const recaps = Object.assign({}, now.recaps, {
            [id]: Object.assign({}, bag, { index: next, freshAt: next === 0 ? 0 : bag.freshAt || 0 }),
          });
          store.set({ recaps });
          pin(12000);
        };
        const pager =
          Boolean(dlg) && seatRecap && seatRecap.total > 1
            ? {
                index: seatRecap.index,
                total: seatRecap.total,
                fresh: Boolean(seatBag && seatBag.freshAt && Date.now() - seatBag.freshAt < 6000),
                onPrev: () => shiftRecap(1),
                onNext: () => shiftRecap(-1),
              }
            : null;

        /* 切到某个会话、它的摘要第一次露面：记成已读，并钉住一会儿让你看得见 */
        React.useEffect(() => {
          const id = state.seatId || latestRecapSession(state.recaps);
          const bag = id && state.recaps ? state.recaps[id] : null;
          if (!bag || !bag.list.length) return;
          const newest = bag.list[0];
          if (!newest || (bag.seenAt || 0) >= newest.at) return;
          const recaps = Object.assign({}, state.recaps, { [id]: Object.assign({}, bag, { seenAt: Date.now() }) });
          store.set({ recaps });
          pin(10000);
        }, [state.seatId, state.recaps]);
        /* the pin lives on the store, so the background timers can pin a card
           too: a reminder raised while you were away has to be readable */
        const pinnedUntil = state.pinnedUntil || 0;
        const dismissed = state.dismissedAt || 0;
        const closedAt = state.closedAt || 0;

        /* 展开/收起是「这张卡」的状态，不是一次性动作：
           每个会话各记各的，切走再切回来还是原样（误点、看一眼就回来都不丢）。
           只有从没点过的会话才默认收起。 */
        const dlgCardId = dlg ? 'recap:' + (seatId || '') : '';
        const openMemo = React.useRef({});
        React.useEffect(() => {
          if (!dlgCardId) return;
          setDlgOpen(Boolean(openMemo.current[dlgCardId]));
        }, [dlgCardId]);

        /* wake up exactly when the pin expires so the card can hide itself */
        React.useEffect(() => {
          if (!dlgKey) return;
          const until = Math.max(pinnedUntil, dismissed);
          const wait = Math.max(0, until - Date.now()) + 40;
          const timer = window.setTimeout(() => setTick((n) => n + 1), wait);
          return () => window.clearTimeout(timer);
        }, [dlgKey, pinnedUntil, dismissed]);

        /* 等待摘要时每秒刷新一次，状态行里的秒数才会动 */
        React.useEffect(() => {
          if (!menuOpen) return;
          if (!state.traceAskAt || state.traceOkAt || state.recapError) return;
          const timer = window.setInterval(() => setTick((n) => n + 1), 1000);
          return () => window.clearInterval(timer);
        }, [menuOpen, state.traceAskAt, state.traceOkAt, state.recapError]);

        /* the pin decides whether the card is on screen by itself; the cross
           only ends the pin, so after dismissing a hover brings it back and a
           click on the pet pins it again until it is dismissed once more */
        const pinnedUp = pinnedUntil > dismissed;
        /* the cross must take effect immediately: the pointer may still be over
           the pet (it usually is, the cross sits right next to it), so a
           dismissed card stays hidden until the pointer leaves and comes back */
        const dlgVisible = Boolean(dlg) && (pinnedUp || (hover && !closedAt));
        /* 卡片/便签开着的状态存进 prefs：重启后没关掉的要自己回来 */
        const markCardOpen = (open) => {
          const cur = store.get().prefs;
          if (cur.cardOpen === open) return;
          const next = Object.assign({}, cur, { cardOpen: open });
          savePrefs(next);
          store.set({ prefs: next });
        };
        const markNoteOpen = (open) => {
          const cur = store.get().prefs;
          if (cur.noteOpen === open) return;
          const next = Object.assign({}, cur, { noteOpen: open });
          savePrefs(next);
          store.set({ prefs: next });
        };
        function pin(ms) {
          const now = Date.now();
          store.set({ pinnedUntil: now + ms, dismissedAt: now, closedAt: 0 });
          markCardOpen(true);
        }


        /* the menu opens upwards unless there is no room above */
        React.useEffect(() => {
          if (!menuOpen) {
            setMenuPos(null);
            setPickerOpen(false);
            return;
          }
          const root = rootRef.current;
          const menu = menuRef.current;
          if (!root || !menu || typeof root.getBoundingClientRect !== 'function') return;
          if (typeof menu.getBoundingClientRect !== 'function') return;
          const box = menu.getBoundingClientRect();
          const pt = menuAnchor.current;
          setMenuPos(
            pt
              ? placeAt(pt, box.width || 190, box.height || 300)
              : placeNear(root.getBoundingClientRect(), box.width || 190, box.height || 300, ['up', 'down', 'right', 'left']),
          );
          /* 打开模型列表后菜单会变长：尺寸一变就重新贴边，不然会溢出屏幕 */
          if (typeof ResizeObserver !== 'function') return;
          const ro = new ResizeObserver(() => {
            const r2 = rootRef.current;
            const m2 = menuRef.current;
            if (!r2 || !m2 || typeof m2.getBoundingClientRect !== 'function') return;
            const b2 = m2.getBoundingClientRect();
            if (!b2.width || !b2.height) return;
            const pt2 = menuAnchor.current;
            setMenuPos(
              pt2
                ? placeAt(pt2, b2.width, b2.height)
                : placeNear(r2.getBoundingClientRect(), b2.width, b2.height, ['up', 'down', 'right', 'left']),
            );
          });
          ro.observe(menu);
          return () => ro.disconnect();
        }, [menuOpen]);

        /* 模型列表是菜单旁边的独立浮层：菜单自己永远不变高，
           所以打开列表不可能把菜单撑出屏幕 */
        React.useEffect(() => {
          if (!pickerOpen || !menuOpen) {
            setPickerPos(null);
            return;
          }
          const place = () => {
            const menu = menuRef.current;
            const panel = pickerRef.current;
            if (!menu || !panel) return;
            if (typeof menu.getBoundingClientRect !== 'function') return;
            if (typeof panel.getBoundingClientRect !== 'function') return;
            const mb = menu.getBoundingClientRect();
            const pb = panel.getBoundingClientRect();
            if (!pb.width || !pb.height) return;
            setPickerPos(placeNear(mb, pb.width, pb.height, ['left', 'right', 'up', 'down'], 10));
          };
          place();
          if (typeof ResizeObserver !== 'function') return;
          const ro = new ResizeObserver(place);
          if (pickerRef.current) ro.observe(pickerRef.current);
          if (menuRef.current) ro.observe(menuRef.current);
          return () => ro.disconnect();
        }, [pickerOpen, menuOpen, models.length, modelsLoading]);

        /* 停下来：站到摘要卡片旁边（没有卡片就回右下角默认位）。
           漫游关掉、开静止，用的都是这一套 */
        const restNearCard = (posOverride) => {
          const now = store.get();
          const pos = posOverride || (cardPos || dlgPos);
          const size = now.prefs.size;
          let spot = null;
          if (pos) {
            const cw = cardBox.w || 300;
            const ch = cardBox.h || 120;
            const card = { left: pos.left, top: pos.top, width: cw, height: ch, right: pos.left + cw, bottom: pos.top + ch };
            /* 气泡实际是 max(48, size*0.79) 见方，再留 3px 间隙 */
            const bubbleH = Math.round(Math.max(48, size * 0.79)) + 3;
            spot = placePetNearCard(card, size, bubbleH);
            /* 卡片留在原处，宠物站到它旁边，两者从此当一个整体 */
            setCardPos({ left: pos.left, top: pos.top });
          } else {
            const vw = window.innerWidth || 1024;
            const vh = window.innerHeight || 768;
            spot = { x: Math.max(0, vw - size - 26), y: Math.max(0, vh - size - 30) };
          }
          if (!spot) return;
          /* 位置是我们自己摆的：别再拿「被挤开前的家」把宠物拽回去 */
          if (homePet) homePet.current = null;
          const next = Object.assign({}, now.prefs, { x: spot.x, y: spot.y });
          setReturning(true);
          store.set({ prefs: next });
          savePrefs(next);
          window.setTimeout(() => setReturning(false), 820);
        };

        /* 开机读一次「主动对话」开关：真身存在宿主那边 */
        React.useEffect(() => {
          let alive = true;
          loadEmoteTool().then((on) => {
            if (alive && store.get().emoteTool !== on) store.set({ emoteTool: on });
          });
          return () => {
            alive = false;
          };
        }, []);

        /* 重启恢复：摘要卡片回到上次的位置，宠物自己站到卡片旁边
           （和漫游关掉时同一套逻辑），而不是把卡片挪到宠物那儿 */
        const bootPlaced = React.useRef(false);
        React.useEffect(() => {
          if (bootPlaced.current || !dlg) return;
          bootPlaced.current = true;
          const saved = store.get().prefs;
          /* 上次没被关掉 → 这次开机就开着（不是「悬停才浮现」） */
          if (saved.cardOpen) {
            store.set({ pinnedUntil: Date.now() + 10 * 365 * 24 * 3600 * 1000, dismissedAt: 0, closedAt: 0 });
          }
          if (saved.cardLeft == null || saved.cardTop == null) return;
          const vw = window.innerWidth || 1024;
          const vh = window.innerHeight || 768;
          /* 这时候卡片还没量过尺寸：拿默认宽度去夹会把贴右边缘的卡片往左推，
             所以量不到就原样恢复，等 resolveLayout 用真实尺寸再夹 */
          const w = cardBox.w;
          const h = cardBox.h;
          const spot = {
            left: w ? Math.round(clampIn(saved.cardLeft, 0, Math.max(0, vw - w))) : Math.round(saved.cardLeft),
            top: h ? Math.round(clampIn(saved.cardTop, 0, Math.max(0, vh - h))) : Math.round(saved.cardTop),
          };
          setCardPos({ left: spot.left, top: spot.top });
          restNearCard(spot);
        }, [dlg, dlgKey]);

        const roamWas = React.useRef(prefs.roam);
        React.useEffect(() => {
          const was = roamWas.current;
          roamWas.current = prefs.roam;
          if (!was || prefs.roam) return undefined;
          restNearCard();
          if (typeof playSprite === 'function') playSprite('hop', false);
          return undefined;
        }, [prefs.roam]);

        /* 漫游时宠物要绕开的方块：摘要卡片、提醒/对话卡片、便签面板 */
        const roamObstacles = () => {
          const out = [];
          if (cardBoxRef.current) out.push(cardBoxRef.current);
          const pushEl = (el) => {
            if (!el || typeof el.getBoundingClientRect !== 'function') return;
            const rect = el.getBoundingClientRect();
            if (!rect || !(rect.width > 0) || !(rect.height > 0)) return;
            out.push({
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
              right: rect.left + rect.width,
              bottom: rect.top + rect.height,
            });
          };
          const extras = extraRefs.current || {};
          Object.keys(extras).forEach((key) => pushEl(extras[key]));
          if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
            pushEl(document.querySelector('[data-junimo-note]'));
          }
          return out;
        };

        roamObstaclesProbe = roamObstacles;

        /* 宠物的盒子：优先量真实位置（漫游过渡中它是动画中的位置，卡片才跟得顺），
           量不到就按 prefs 推算 */
        const petRect = () => {
          const root = rootRef.current;
          if (root && typeof root.getBoundingClientRect === 'function') {
            const rect = root.getBoundingClientRect();
            if (rect && rect.width) return rect;
          }
          const now = store.get().prefs;
          if (now.x == null || now.y == null) return null;
          return {
            left: now.x,
            top: now.y,
            width: now.size,
            height: now.size,
            right: now.x + now.size,
            bottom: now.y + now.size,
          };
        };

        /* the recap card defaults to below the pet */
        React.useEffect(() => {
          if (!dlg) {
            setDlgPos(null);
            roamAnchor.current = null;
            return;
          }
          const card = dlgRef.current;
          if (!card) return;
          const box = typeof card.getBoundingClientRect === 'function' ? card.getBoundingClientRect() : null;
          const w = (box && box.width) || card.offsetWidth || 300;
          const h = (box && box.height) || card.offsetHeight || 120;
          const live = petRect();
          if (!live) return;
          /* 宠物正等着回原位（被卡片挤开过）时卡片别动，
             否则「卡片跟着宠物走 + 宠物回原位」互相顶，谁都回不去 */
          if (homePet.current && !dragging) return;
          /* 提醒卡片跟着宠物走；漫游时摘要卡片不跟：位置在卡片出现时冻住，
             否则宠物一边走卡片一边飘，根本没法读 */
          /* 摘要卡片只在漫游关着时跟着宠物走；漫游时位置冻住，否则边读边飘 */
          const follows = !prefs.roam;
          if (!follows && !roamAnchor.current) roamAnchor.current = live;
          if (follows) roamAnchor.current = null;
          const anchor = follows || !roamAnchor.current ? live : roamAnchor.current;
          cardAnchorProbe.current = anchor;
          setCardBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
          /* 卡片别摆到宠物被挤开前的「家」上，否则它永远回不去 */
          const homeBox = homeSpot.current;
          const pos = placeCardNear(anchor, w, h, 8, homeBox, decoBoxes(anchor));

          /* 位置没变就别 setState：dlg 每次渲染都是新对象，会把这个 effect
             重新叫起来，白白多渲染一轮 */
          setDlgPos((prev) =>
            prev && prev.left === pos.left && prev.top === pos.top && prev.side === pos.side ? prev : pos,
          );
          /* 用户定过位置（拖过 / 重启恢复）就别用自动摆放的位置覆盖它 */
          if (!cardPos) queueCardPos(pos);
        }, [dlgKey, dlgKind, size, dlgOpen, tick, prefs.x, prefs.y, prefs.roam, cardSize.w, cardSize.h]);

        /* 副卡片布局：提醒卡片和对话卡片避让摘要卡片，彼此也不许重叠 */
        React.useLayoutEffect(() => {
          if (!extras.length) {
            setExtraPos((prev) => (Object.keys(prev).length ? {} : prev));
            return;
          }
          const pet = petRect();
          const vw = window.innerWidth || 1024;
          const vh = window.innerHeight || 768;
          const gap = 6;
          const occupied = [];
          const recapBox = dlg ? cardBoxNow() : null;
          if (recapBox) occupied.push(recapBox);
          if (pet) {
            occupied.push({
              left: pet.left,
              top: pet.top,
              width: pet.width,
              height: pet.height,
              right: pet.left + pet.width,
              bottom: pet.top + pet.height,
            });
            /* 头顶的气泡和星星也算障碍：提醒卡片放上方时不许压住它们 */
            const deco = decoBoxes(pet);
            for (let i = 0; i < deco.length; i += 1) occupied.push(deco[i]);
          }
          const next = {};
          extras.forEach((ex) => {
            const el = extraRefs.current[ex.key];
            const box = el && typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
            const w = (box && box.width) || (el && el.offsetWidth) || 240;
            const h = (box && box.height) || (el && el.offsetHeight) || 60;
            /* 提醒卡片和对话卡片跟着祝尼魔走（漫游时也跟），
               所以先试宠物四周，再退到摘要卡片四周 */
            const cands = [];
            if (pet) {
              const cx = pet.left + pet.width / 2 - w / 2;
              cands.push([cx, pet.top + pet.height + gap]);
              cands.push([cx, pet.top - gap - h]);
              cands.push([pet.left + pet.width + gap, pet.top]);
              cands.push([pet.left - gap - w, pet.top]);
            }
            if (recapBox) {
              cands.push([recapBox.left, recapBox.bottom + gap]);
              cands.push([recapBox.left, recapBox.top - gap - h]);
              cands.push([recapBox.right + gap, recapBox.top]);
              cands.push([recapBox.left - gap - w, recapBox.top]);
            }
            cands.push([8, 8]);
            let spot = null;
            for (let i = 0; i < cands.length; i += 1) {
              const left = Math.round(clampIn(cands[i][0], 0, Math.max(0, vw - w)));
              const top = Math.round(clampIn(cands[i][1], 0, Math.max(0, vh - h)));
              const rect = { left, top, width: w, height: h, right: left + w, bottom: top + h };
              if (occupied.every((other) => !overlaps(rect, other))) {
                spot = { left, top };
                occupied.push(rect);
                break;
              }
            }
            if (!spot) {
              /* 实在没地方：沿摘要卡片往下摞，宁可压宠物也不压摘要卡片 */
              const base = recapBox ? recapBox.bottom + gap : 8;
              const left = Math.round(clampIn(recapBox ? recapBox.left : 8, 0, Math.max(0, vw - w)));
              const top = Math.round(clampIn(base + occupied.length * 8, 0, Math.max(0, vh - h)));
              spot = { left, top };
              occupied.push({ left, top, width: w, height: h, right: left + w, bottom: top + h });
            }
            next[ex.key] = spot;
          });
          setExtraPos((prev) => {
            const keys = Object.keys(next);
            if (keys.length !== Object.keys(prev).length) return next;
            for (let i = 0; i < keys.length; i += 1) {
              const a = prev[keys[i]];
              const b = next[keys[i]];
              if (!a || a.left !== b.left || a.top !== b.top) return next;
            }
            return prev;
          });
        });

        /* 每次渲染后都量一次卡片尺寸：高度可能因为折叠、翻页换内容、字体加载而变，
           不依赖「谁触发了变化」。值没变时 setCardBox 返回原对象，不会自激。 */
        React.useLayoutEffect(() => {
          const card = dlgRef.current;
          if (!card) return;
          const box = typeof card.getBoundingClientRect === 'function' ? card.getBoundingClientRect() : null;
          const w = (box && box.width) || card.offsetWidth || 300;
          const h = (box && box.height) || card.offsetHeight || 120;
          setCardBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
        });

        /* 卡片尺寸变了（折叠↔展开）：贴下半区的保持底边不动，上半区保持顶边不动，
           折叠再展开要回到原位，跟便签一个逻辑。

           两个坑都踩过，所以这么写：
           1) 基准不能用 dlgPos——自动摆放已经按新高度重算过，再补偿一次会多跳一个高度差；
              要用「上一帧卡片实际画在哪」。
           2) 这个基准必须每次渲染都刷新：补偿生效后的新位置要被下一帧记住，
              否则下一次折叠会拿旧 top 再算一遍，卡片一轮一轮往下漂。 */
        const lastCardBox = React.useRef(null);
        React.useLayoutEffect(() => {
          const h = cardBox.h || 120;
          const shown = cardShown();
          const prev = lastCardBox.current;
          if (!shown) {
            lastCardBox.current = null;
            return;
          }
          lastCardBox.current = { left: shown.left, top: shown.top, h };
          if (!prev || prev.h === h) return;
          const vh = window.innerHeight || 768;
          /* 上半区：顶边不动（什么都不用做）；下半区：底边不动 */
          if (prev.top + prev.h / 2 <= vh / 2) return;
          const top = clampIn(prev.top + prev.h - h, 0, Math.max(0, vh - h));
          if (top !== shown.top) {
            yieldFlash();
            setCardPos({ left: shown.left, top });
          }
        });

        /* 布局裁决：只在这里保证「不溢出屏幕、不互相遮挡」。
           每次渲染后检查，违反就修一处然后重新渲染，最多两轮就收敛。
           折叠、展开、拖边、拖拽、窗口缩放都走同一条路径。 */
        const resolveLayout = () => {
          if (dragging || cardDragRef.current) return;
          const vw = window.innerWidth || 1024;
          const vh = window.innerHeight || 768;
          const now = store.get().prefs;
          let w = cardBox.w || 300;
          let h = cardBox.h || 120;
          /* 尺寸直接量 DOM：字体加载、换内容都可能让卡片变高而不触发渲染 */
          const el = dlgRef.current;
          if (el) {
            const box = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
            const dw = (box && box.width) || el.offsetWidth || w;
            const dh = (box && box.height) || el.offsetHeight || h;
            if (dw !== cardBox.w || dh !== cardBox.h) {
              setCardBox({ w: dw, h: dh });
              return;
            }
            w = dw;
            h = dh;
          }
          const raw = cardPos || dlgPos;

          /* 1) 卡片溢出 → 按当前尺寸夹回视口 */
          if (raw) {
            const left = clampIn(raw.left, 0, Math.max(0, vw - w));
            const top = clampIn(raw.top, 0, Math.max(0, vh - h));
            if (left !== raw.left || top !== raw.top) {
              yieldFlash();
              setCardPos({ left, top });
              return;
            }
          }
          /* 2) 宠物溢出 → 夹回视口 */
          if (now.x != null && now.y != null) {
            const px = clampIn(now.x, 0, Math.max(0, vw - now.size));
            const py = clampIn(now.y, 0, Math.max(0, vh - now.size));
            if (px !== now.x || py !== now.y) {
              yieldFlash();
              patchPrefs({ x: px, y: py }, false);
              return;
            }
          }
          /* 卡片缩回去之后，宠物回到被挤开之前的位置（漫游时它自己在走，不拽） */
          if (homePet.current && !now.roam && now.x != null && now.y != null) {
            const home = homePet.current;
            const hx = clampIn(home.x, 0, Math.max(0, vw - now.size));
            const hy = clampIn(home.y, 0, Math.max(0, vh - now.size));
            const homeBox = boxOf(hx, hy, now.size);
            const cardNow = raw
              ? { left: raw.left, top: raw.top, width: w, height: h, right: raw.left + w, bottom: raw.top + h }
              : null;
            if (!cardNow || !overlaps(homeBox, cardNow)) {
              homePet.current = null;
              if (hx !== now.x || hy !== now.y) {
                yieldFlash();
                patchPrefs({ x: hx, y: hy }, false);
                return;
              }
            }
          }
          /* 2b) 卡片压住头顶的表情气泡/星星 → 把卡片让开（提醒卡片在 extras 布局里已经避让） */
          {
            const shownCard = cardBoxNow();
            const petNow = petRect();
            const deco = decoBoxes(petNow);
            if (shownCard && petNow && deco.length && deco.some((d) => overlaps(shownCard, d))) {
              const alt = placeCardNear(petNow, shownCard.width, shownCard.height, 8, homeSpot.current, deco);
              if (alt && (alt.left !== shownCard.left || alt.top !== shownCard.top)) {
                setCardPos({ left: alt.left, top: alt.top });
                return;
              }
            }
          }

          /* 3) 互相遮挡 → 宠物优先让到卡片上/下方 */
          if (raw && now.x != null && now.y != null) {
            const card = { left: raw.left, top: raw.top, width: w, height: h, right: raw.left + w, bottom: raw.top + h };
            const pet = boxOf(now.x, now.y, now.size);
            if (overlaps(pet, card)) {
              const moved = pushOut(pet, card, ['down', 'up', 'left', 'right']);
              if (moved && (moved.left !== now.x || moved.top !== now.y)) {
                /* 漫游时宠物自己在走，不用记原位 */
                if (!homePet.current && !now.roam) {
                  homePet.current = { x: now.x, y: now.y };
                  homeSpot.current = boxOf(now.x, now.y, now.size);
                }
                yieldFlash();
                patchPrefs({ x: moved.left, y: moved.top }, false);
                return;
              }
              /* 宠物实在没地方去，就把卡片挪到另一边 */
              const alt = placeCardNear(petRect(), w, h, 8, null, decoBoxes(pet));
              if (alt && (alt.left !== raw.left || alt.top !== raw.top)) {
                setCardPos({ left: alt.left, top: alt.top });
              }
            }
          }
        };
        /* 每次渲染后检查一遍；另外每 400ms 兜底一次——
           有些重叠是「没有渲染」的情况下产生的（比如卡片刚从提醒切回摘要），
           只靠 effect 会一直冻着 */
        React.useLayoutEffect(() => {
          resolveLayout();
        });
        const resolveRef = React.useRef(null);
        resolveRef.current = resolveLayout;
        React.useEffect(() => {
          const id = window.setInterval(() => {
            if (resolveRef.current) resolveRef.current();
          }, 400);
          return () => window.clearInterval(id);
        }, []);

        React.useEffect(() => {
          const card = dlgRef.current;
          if (!card || typeof ResizeObserver !== 'function') return undefined;
          const ro = new ResizeObserver(() => setTick((n) => n + 1));
          ro.observe(card);
          return () => ro.disconnect();
        }, [dlgKey]);

        /* 卡片可以被拖走：漫游时卡片不跟宠物，被挡住了就自己挪开 */
        const cardDragRef = React.useRef(null);
        /* 按实测尺寸夹进视口：展开变高之后位置可能已经越界 */
        const clampCard = (pos) => {
          if (!pos) return null;
          /* 还没量到真实尺寸时别夹：默认宽度会把贴右边缘的卡片往左推，
             等 resolveLayout 拿到真实尺寸再夹 */
          const cw = cardBox.w;
          const ch = cardBox.h;
          const vw = window.innerWidth || 1024;
          const vh = window.innerHeight || 768;
          return {
            left: cw ? Math.min(Math.max(0, pos.left), Math.max(0, vw - cw)) : Math.max(0, pos.left),
            top: ch ? Math.min(Math.max(0, pos.top), Math.max(0, vh - ch)) : Math.max(0, pos.top),
          };
        };
        /* 宠物 + 卡片当作一个整体时的可动范围：两边都得留在屏幕里 */
        /* 卡片现在画在哪儿 */
        const cardShown = () => clampCard(cardPos || dlgPos);
        /* 测试用：把卡片布局的内部状态快照出去 */
        const cardBoxNow = () => {
          const pos = cardShown();
          if (!pos) return null;
          const w = cardBox.w || 300;
          const h = cardBox.h || 120;
          return { left: pos.left, top: pos.top, width: w, height: h, right: pos.left + w, bottom: pos.top + h };
        };
        const boxOf = (x, y, size) => ({ left: x, top: y, width: size, height: size, right: x + size, bottom: y + size });
        const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

        /* called whenever fresh staleness numbers arrive */
        /* 拖完检查一下宠物中心点是不是还能被点到：被别的元素盖住就往下挪，
           直到露出来为止（桌面壳的窗口顶栏拖动区是主要嫌疑） */
        const ensureReachable = () => {
          if (typeof document.elementFromPoint !== 'function') return;
          let changed = false;
          for (let i = 0; i < 8; i += 1) {
            const prefs = store.get().prefs;
            if (prefs.x == null || prefs.y == null) break;
            const hit = document.elementFromPoint(prefs.x + prefs.size / 2, prefs.y + prefs.size / 2);
            if (!hit) break;
            const mine = hit.closest && hit.closest('.jp-pet, .jp-dlg, .jp-note, .jp-menu');
            if (mine) break;
            const maxY = Math.max(0, window.innerHeight - prefs.size - 4);
            if (prefs.y >= maxY) break;
            const next = Object.assign({}, prefs, { y: Math.min(maxY, prefs.y + 40) });
            savePrefs(next);
            store.set({ prefs: next });
            changed = true;
          }
          return changed;
        };
        reachProbe.current = ensureReachable;

        const clampIn = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
        /* 把宽高为 w×h 的浮层放在指针处，放不下就朝反方向展开 */
        const placeAt = (pt, w, h) => {
          const vw = window.innerWidth || 1024;
          const vh = window.innerHeight || 768;
          let left = pt.x;
          let top = pt.y;
          if (left + w > vw) left = pt.x - w;
          if (top + h > vh) top = pt.y - h;
          return {
            left: Math.round(clampIn(left, 0, Math.max(0, vw - w))),
            top: Math.round(clampIn(top, 0, Math.max(0, vh - h))),
          };
        };
        /* 被挡住的那个往旁边让：按给定优先级挑方向，位移最小、又还在屏幕里 */
        const pushOut = (box, other, order) => {
          const vw = window.innerWidth || 1024;
          const vh = window.innerHeight || 768;
          const gap = 6;
          const all = {
            up: { left: box.left, top: other.top - gap - box.height },
            down: { left: box.left, top: other.bottom + gap },
            left: { left: other.left - gap - box.width, top: box.top },
            right: { left: other.right + gap, top: box.top },
          };
          const tryDirs = (dirs) => {
            let best = null;
            for (const dir of dirs) {
              const c = all[dir];
              if (!c) continue;
              if (c.left < 0 || c.top < 0 || c.left + box.width > vw || c.top + box.height > vh) continue;
              const d = Math.abs(c.left - box.left) + Math.abs(c.top - box.top);
              if (!best || d < best.d) best = { left: c.left, top: c.top, d };
            }
            return best;
          };
          const prefer = order && order.length ? order : ['up', 'down', 'left', 'right'];
          const first =
            tryDirs(prefer.filter((d) => d === 'up' || d === 'down')) ||
            tryDirs(prefer.filter((d) => d === 'left' || d === 'right'));
          return first ? { left: Math.round(first.left), top: Math.round(first.top) } : null;
        };

        const cardDrag = {
          onPointerDown: (event) => {
            const target = event.target;
            if (target && target.closest && target.closest('button,[data-jp-grip],[data-jp-pager]')) return;
            if (event.button != null && event.button !== 0) return;
            const base = cardShown();
            if (!base) return;
            /* 阻止浏览器把拖动当成选中文字 */
            if (typeof event.preventDefault === 'function') event.preventDefault();
            cardDragRef.current = {
              id: event.pointerId,
              x: event.clientX,
              y: event.clientY,
              left: base.left,
              top: base.top,
              moved: false,
            };
            try {
              event.currentTarget.setPointerCapture(event.pointerId);
            } catch (error) {
              /* ignore */
            }
          },
          onPointerMove: (event) => {
            const info = cardDragRef.current;
            if (!info || info.id !== event.pointerId) return;
            const dx = event.clientX - info.x;
            const dy = event.clientY - info.y;
            if (!info.moved && Math.abs(dx) + Math.abs(dy) <= 3) return;
            /* 真的拖动卡片了才放弃归位：点一下头部展开不算 */
            homePet.current = null;
            info.moved = true;
            const el = dlgRef.current;
            const w = (el && el.offsetWidth) || 300;
            const h = (el && el.offsetHeight) || 120;
            const left = Math.min(Math.max(0, window.innerWidth - w), Math.max(0, info.left + dx));
            const top = Math.min(Math.max(0, window.innerHeight - h), Math.max(0, info.top + dy));
            const nowPrefs = store.get().prefs;
            const nextCard = { left: Math.round(left), top: Math.round(top) };
            if ((!nowPrefs.roam || nowPrefs.still) && nowPrefs.x != null && nowPrefs.y != null) {
              /* 漫游关着、或者开着「静止」：拖卡片，宠物按同样的位移跟着走（被拖的贴边优先） */
              const dx = nextCard.left - (info.last ? info.last.left : info.left);
              const dy = nextCard.top - (info.last ? info.last.top : info.top);
              const vw2 = window.innerWidth || 1024;
              const vh2 = window.innerHeight || 768;
              let px = clampIn(nowPrefs.x + dx, 0, Math.max(0, vw2 - nowPrefs.size));
              let py = clampIn(nowPrefs.y + dy, 0, Math.max(0, vh2 - nowPrefs.size));
              const card = {
                left: nextCard.left,
                top: nextCard.top,
                width: w,
                height: h,
                right: nextCard.left + w,
                bottom: nextCard.top + h,
              };
              if (overlaps(boxOf(px, py, nowPrefs.size), card)) {
                const moved = pushOut(boxOf(px, py, nowPrefs.size), card, ['up', 'down', 'left', 'right']);
                if (moved) {
                  px = moved.left;
                  py = moved.top;
                }
              }
              patchPrefs({ x: px, y: py }, false);
            }
            info.last = nextCard;
            setCardPos({ left: nextCard.left, top: nextCard.top });
          },
          onPointerUp: (event) => {
            const info = cardDragRef.current;
            if (!info) return;
            cardDragRef.current = null;
            if (info.moved && dragGuard) dragGuard.current = true;
            if (info.moved) rememberCardPos(info.last);
          },
        };

        const cardFit = cardShown();
        cardBoxRef.current = cardFit
          ? {
              left: cardFit.left,
              top: cardFit.top,
              width: cardBox.w || 300,
              height: cardBox.h || 120,
              right: cardFit.left + (cardBox.w || 300),
              bottom: cardFit.top + (cardBox.h || 120),
            }
          : null;
        const cardLeft = cardFit ? cardFit.left : 0;
        const cardTop = cardFit ? cardFit.top : 0;
        /* 表情气泡：放不下就翻面，绝不溢出屏幕、绝不压卡片 */
        const bubbleW = Math.max(48, Math.round(size * 0.79));
        const bubbleDown = (() => {
          if (prefs.y == null) return false;
          const vh2 = window.innerHeight || 768;
          const at = (top) => ({
            left: (prefs.x || 0) + size / 2 - bubbleW / 2,
            top,
            width: bubbleW,
            height: bubbleW,
            right: (prefs.x || 0) + size / 2 + bubbleW / 2,
            bottom: top + bubbleW,
          });
          const up = at(prefs.y - bubbleW - 3);
          const down = at(prefs.y + size + 3);
          const cw = cardBox.w || 300;
          const ch = cardBox.h || 120;
          const cardRect = cardFit
            ? { left: cardFit.left, top: cardFit.top, width: cw, height: ch, right: cardFit.left + cw, bottom: cardFit.top + ch }
            : null;
          const okUp = up.top >= 0 && !(cardRect && overlaps(up, cardRect));
          const okDown = down.top + bubbleW <= vh2 && !(cardRect && overlaps(down, cardRect));
          if (okUp) return false;
          if (okDown) return true;
          return up.top < 0;
        })();

        const style = { position: 'fixed', left: 0, top: 0, width: size, height: size };
        if (prefs.x == null || prefs.y == null) {
          style.right = '26px';
          style.bottom = '30px';
          style.left = 'auto';
          style.top = 'auto';
        } else {
          style.left = prefs.x + 'px';
          style.top = prefs.y + 'px';
        }

        const pose = state.pose || 'idle';
        const emote = state.emote;

        return h(
          'div',
          {
            className:
              'jp-root' +
              ((prefs.roam && !prefs.still && !dragging) || returning ? ' jp-roaming' : '') +
              (yielding ? ' jp-yield' : ''),
            style,
            ref: rootRef,
            'data-junimo-pet': 'root',
            'data-jp-sprite': sprite.name,
            /* 只有指针真的落在宠物或摘要卡片上才算“悬停”；
               便签、菜单、气泡这些同属 root 的浮层不能算 */
            onPointerOver: (event) => {
              const target = event.target;
              setHover(Boolean(target && target.closest && target.closest('.jp-pet, .jp-dlg')));
            },
            onPointerLeave: () => {
              setHover(false);
              if (store.get().closedAt) store.set({ closedAt: 0 });
            },
          },
          /* the emote bubble must never sit on top of the open menu */
          emote && !menuOpen ? h(Bubble, { emote: emote.id, size, down: bubbleDown }) : null,
          dlg
            ? h(Dialog, {
                title: dlg.title || '',
                line: dlg.line,
                points: dlg.points,
                kind: dlg.kind || '',
                pager: pager,
                cardSize: cardSize,
                onResizeStart: startCardResize,
                dragGuard: dragGuard,
                open: dlgOpen,
                onToggle: () =>
                  setDlgOpen((open) => {
                    const next = !open;
                    if (dlgCardId) openMemo.current[dlgCardId] = next;
                    return next;
                  }),
                onClose: () => {
                  const now = Date.now();
                  store.set({ pinnedUntil: now, dismissedAt: now, closedAt: now });
                  markCardOpen(false);
                },
                visible: dlgVisible,
                fontPx: Math.max(11, Math.round(size * 0.15)),
                refEl: dlgRef,
                drag: cardDrag,
                onMenu: onContextMenu,

                style: cardFit
                  ? {
                      position: 'fixed',
                      left: cardLeft + 'px',
                      top: cardTop + 'px',
                    }
                  : { position: 'fixed', left: '8px', top: '8px', visibility: 'hidden' },
              })
            : null,
          extras.map((ex) =>
            h(ExtraCard, {
              key: ex.key,
              kind: ex.kind,
              title: ex.card.title || '',
              line: ex.card.line || '',
              fontPx: Math.max(11, Math.round(size * 0.15)),
              refEl: (el) => {
                if (el) extraRefs.current[ex.key] = el;
              },
              style: extraPos[ex.key]
                ? { position: 'fixed', left: extraPos[ex.key].left + 'px', top: extraPos[ex.key].top + 'px' }
                : { position: 'fixed', left: '-9999px', top: '-9999px' },
              onClose: () => {
                if (ex.kind === 'talk') store.set({ talkCard: null });
                else store.set({ dialog: null });
              },
            }),
          ),
          menuOpen
            ? h(
                'div',
                {
                  className: 'jp-menu',
                  role: 'menu',
                  ref: menuRef,
                  'data-junimo-menu': '',
                  style: Object.assign(
                    { fontSize: Math.max(11, Math.round(size * 0.13)) + 'px' },
                    menuPos
                      ? { position: 'fixed', left: menuPos.left + 'px', top: menuPos.top + 'px', right: 'auto', bottom: 'auto', transform: 'none' }
                      : { visibility: 'hidden' },
                  ),
                  onPointerDown: (e) => e.stopPropagation(),
                  onContextMenu: (e) => e.preventDefault(),
                },
                h(
                  'button',
                  {
                    type: 'button',
                    role: 'menuitemcheckbox',
                    'aria-checked': prefs.muted ? 'true' : 'false',
                    onClick: () => {
                      const muted = !store.get().prefs.muted;
                      patchPrefs({ muted });
                      if (!muted) Voice.play('hello');
                    },
                  },
                  h('span', null, copy.sound),
                  h('span', { className: 'jp-menu-value' }, prefs.muted ? copy.off : copy.on),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    role: 'menuitem',
                    onClick: () => {
                      Voice.play('approval');
                      showEmote('alert', { ttl: 2400 });
                    },
                  },
                  h('span', null, copy.test),
                ),
                h('div', { className: 'jp-menu-label' }, copy.color),
                h(
                  'div',
                  { className: 'jp-swatches', role: 'radiogroup', 'aria-label': copy.color },
                  COLORS.map((c) =>
                    h('button', {
                      key: c.id,
                      type: 'button',
                      role: 'radio',
                      'aria-checked': prefs.color === c.id ? 'true' : 'false',
                      'aria-label': c.name,
                      title: c.name,
                      className: 'jp-swatch',
                      'data-active': prefs.color === c.id ? 'true' : 'false',
                      style: { background: c.b },
                      onClick: () => patchPrefs({ color: c.id }),
                    }),
                  ),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    role: 'menuitemcheckbox',
                    'aria-checked': prefs.mood ? 'true' : 'false',
                    onClick: () => patchPrefs({ mood: !store.get().prefs.mood }),
                  },
                  h('span', null, copy.mood),
                  h('span', { className: 'jp-menu-value' }, prefs.mood ? copy.on : copy.off),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    role: 'menuitemcheckbox',
                    'data-jp-emote-tool': '',
                    'aria-checked': state.emoteTool ? 'true' : 'false',
                    title: copy.emoteHint,
                    onClick: () => {
                      setMenuOpen(false);
                      if (store.get().emoteTool) {
                        /* 关掉不需要确认：省钱的方向，点了就关 */
                        store.set({ emoteTool: false });
                        saveEmoteTool(false).then((actual) => store.set({ emoteTool: actual }));
                        return;
                      }
                      /* 打开会多花 token：先讲清楚是什么、用哪个模型，确认了才真开 */
                      store.set({ emoteAskOpen: true });
                    },
                  },
                  h('span', null, copy.emote),
                  h('span', { className: 'jp-menu-value' }, state.emoteTool ? copy.on : copy.off),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    role: 'menuitemcheckbox',
                    'aria-checked': prefs.still ? 'true' : 'false',
                    title: copy.stillHint,
                    onClick: () => {
                      const on = !store.get().prefs.still;
                      patchPrefs({ still: on });
                      if (!on) return;
                      /* 静止 = 站定：和漫游关掉时一样，回到卡片旁边（没卡片回右下角），
                         动作换成正面、手脚收起来的那一帧 */
                      store.set({ sprite: { name: 'hop', mirror: false, seq: Date.now() } });
                      restNearCard();
                    },
                  },
                  h('span', null, copy.still),
                  h('span', { className: 'jp-menu-value' }, prefs.still ? copy.on : copy.off),
                ),
                prefs.still
                  ? null
                  : h(
                      'button',
                      {
                        type: 'button',
                        role: 'menuitemcheckbox',
                        'aria-checked': prefs.roam ? 'true' : 'false',
                        title: copy.roamHint,
                        onClick: () => patchPrefs({ roam: !store.get().prefs.roam }),
                      },
                      h('span', null, copy.roam),
                      h('span', { className: 'jp-menu-value' }, prefs.roam ? copy.on : copy.off),
                    ),
                h(
                  'button',
                  {
                    type: 'button',
                    role: 'menuitemcheckbox',
                    'aria-checked': seatKey && talkMap[seatKey] === true ? 'true' : 'false',
                    title: seatKey ? copy.talkHint : copy.talkNoSeat,
                    disabled: !seatKey,
                    onClick: () => {
                      if (!seatKey) return;
                      const map = Object.assign({}, talkMap);
                      if (map[seatKey] === true) {
                        delete map[seatKey];
                        patchPrefs({ talkBySession: map });
                        return;
                      }
                      if (!prefs.aiProvider || !prefs.aiModel) {
                        /* 还没选模型：先选一个，选完顺手给这个会话打开 */
                        setPickerIntent('talk');
                        setPickerOpen(true);
                        return;
                      }
                      map[seatKey] = true;
                      patchPrefs({ talkBySession: map });
                    },
                  },
                  h('span', null, copy.talk),
                  h(
                    'span',
                    { className: 'jp-menu-value' },
                    seatKey && talkMap[seatKey] === true ? copy.on : copy.off,
                  ),
                ),
                aiOn && recapStatus()
                  ? h(
                      'div',
                      {
                        className:
                          'jp-recap-status' + (state.traceAskAt || state.recapError ? ' jp-recap-actionable' : ''),
                      },
                      h('div', { className: 'jp-recap-text' }, recapStatus()),
                      /* 动作按钮长在状态块里：一眼看出它是对这一行的操作 */
                      state.traceAskAt
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'jp-recap-act',
                              'data-jp-stop': '',
                              onClick: () => {
                                if (typeof stopRecap === 'function') stopRecap();
                              },
                            },
                            '▸ ' + copy.stop,
                          )
                        : state.recapError
                          ? h(
                              'button',
                              {
                                type: 'button',
                                className: 'jp-recap-act',
                                'data-jp-retry': '',
                                onClick: () => {
                                  if (typeof retryRecap === 'function') retryRecap();
                                },
                              },
                              '▸ ' + copy.retry,
                            )
                          : null,
                    )
                  : null,
                h(
                  'button',
                  {
                    type: 'button',
                    role: 'menuitemcheckbox',
                    'aria-checked': prefs.keep ? 'true' : 'false',
                    title: copy.keepHint,
                    onClick: () => {
                      const next = !store.get().prefs.keep;
                      patchPrefs({ keep: next });
                      /* 关掉就立刻裁到只剩最新一条，别留着看不见的旧摘要 */
                      /* 只改设置，不立刻裁剪：下次启动时按新设置裁（避免误点一下旧摘要就没了） */
                    },
                  },
                  h('span', null, copy.keep),
                  h('span', { className: 'jp-menu-value' }, prefs.keep ? copy.on : copy.off),
                ),
                prefs.keep
                  ? h(
                      'div',
                      { className: 'jp-menu-step' },
                      h('span', { className: 'jp-menu-step-label' }, copy.keepCount),
                      h(
                        'div',
                        { className: 'jp-step' },
                        h(
                          'button',
                          {
                            type: 'button',
                            'data-jp-keep-down': '',
                            'aria-label': copy.keepCount + ' -',
                            disabled: prefs.keepCount <= 2,
                            onClick: () => {
                              patchPrefs({ keepCount: Math.max(2, store.get().prefs.keepCount - 1) });
                            },
                          },
                          '−',
                        ),
                        h('span', { className: 'jp-step-value' }, String(prefs.keepCount)),
                        h(
                          'button',
                          {
                            type: 'button',
                            'data-jp-keep-up': '',
                            'aria-label': copy.keepCount + ' +',
                            disabled: prefs.keepCount >= 20,
                            onClick: () => {
                              patchPrefs({ keepCount: Math.min(20, store.get().prefs.keepCount + 1) });
                            },
                          },
                          '+',
                        ),
                      ),
                    )
                  : null,
                h(
                  'button',
                  {
                    type: 'button',
                    role: 'menuitem',
                    title: copy.modelHint,
                    onClick: () => {
                      setPickerIntent('model');
                      setPickerOpen((open) => !open);
                    },
                  },
                  h('span', null, copy.model),
                  h(
                    'span',
                    { className: 'jp-menu-value' },
                    prefs.aiModel ? (prefs.aiModel.length > 14 ? prefs.aiModel.slice(0, 13) + '…' : prefs.aiModel) : copy.none,
                  ),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    role: 'menuitem',
                    onClick: () => {
                      setMenuOpen(false);
                      setNoteOpen(true);
                    },
                  },
                  h('span', null, copy.note),
                ),
                h(
                  'div',
                  { className: 'jp-menu-step', title: copy.noteImagesHint },
                  h('span', { className: 'jp-menu-step-label' }, copy.noteImages),
                  h(
                    'div',
                    { className: 'jp-step' },
                    h(
                      'button',
                      {
                        type: 'button',
                        'data-jp-img-down': '',
                        'aria-label': copy.noteImages + ' -',
                        disabled: prefs.noteMaxImages <= 1,
                        onClick: () => {
                          patchPrefs({ noteMaxImages: Math.max(1, store.get().prefs.noteMaxImages - 1) });
                        },
                      },
                      '−',
                    ),
                    h('span', { className: 'jp-step-value' }, String(prefs.noteMaxImages)),
                    h(
                      'button',
                      {
                        type: 'button',
                        'data-jp-img-up': '',
                        'aria-label': copy.noteImages + ' +',
                        disabled: prefs.noteMaxImages >= 9,
                        onClick: () => {
                          patchPrefs({ noteMaxImages: Math.min(9, store.get().prefs.noteMaxImages + 1) });
                        },
                      },
                      '+',
                    ),
                  ),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    role: 'menuitem',
                    onClick: () => {
                      const index = SIZES.indexOf(store.get().prefs.size);
                      patchPrefs({ size: SIZES[(index + 1) % SIZES.length] });
                    },
                  },
                  h('span', null, copy.size),
                  h('span', { className: 'jp-menu-value' }, size + 'px'),
                ),
              )
            : null,
          state.emoteAskOpen
            ? h(
                'div',
                {
                  className: 'jp-ask-mask',
                  'data-jp-emote-ask': '',
                  onPointerDown: (e) => e.stopPropagation(),
                  onClick: (e) => {
                    /* 点空白处 = 算了 */
                    if (e.target === e.currentTarget) store.set({ emoteAskOpen: false });
                  },
                  onContextMenu: (e) => e.preventDefault(),
                },
                h(
                  'div',
                  {
                    className: 'jp-ask',
                    role: 'dialog',
                    'aria-modal': 'true',
                    'aria-label': copy.emoteAsk,
                    style: { fontSize: Math.max(11, Math.round(size * 0.14)) + 'px' },
                  },
                  h('div', { className: 'jp-ask-head' }, copy.emoteAsk),
                  h('p', { className: 'jp-ask-p' }, copy.emoteAskWhat),
                  h('p', { className: 'jp-ask-p' }, copy.emoteAskModel),
                  h('p', { className: 'jp-ask-p' }, copy.emoteAskCost),
                  h(
                    'div',
                    { className: 'jp-ask-acts' },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'jp-ask-no',
                        'data-jp-emote-no': '',
                        onClick: () => store.set({ emoteAskOpen: false }),
                      },
                      copy.emoteAskNo,
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'jp-ask-ok',
                        'data-jp-emote-ok': '',
                        onClick: () => {
                          store.set({ emoteAskOpen: false, emoteTool: true });
                          saveEmoteTool(true).then((actual) => store.set({ emoteTool: actual }));
                        },
                      },
                      copy.emoteAskOk,
                    ),
                  ),
                ),
              )
            : null,
          pickerOpen && menuOpen
            ? h(
                'div',
                {
                  className: 'jp-picker',
                  ref: pickerRef,
                  'data-junimo-picker': '',
                  style: Object.assign(
                    { fontSize: Math.max(11, Math.round(size * 0.13)) + 'px' },
                    pickerPos
                      ? { position: 'fixed', left: pickerPos.left + 'px', top: pickerPos.top + 'px' }
                      : { position: 'fixed', left: '8px', top: '8px', visibility: 'hidden' },
                  ),
                },
                  modelsLoading
                    ? h('div', { className: 'jp-picker-note' }, copy.loading)
                    : models.length
                      ? models.map((item, index) =>
                      h(
                        'button',
                        {
                          key: index,
                          type: 'button',
                          className:
                            'jp-picker-item' +
                            (item.provider === prefs.aiProvider && item.model === prefs.aiModel ? ' jp-picker-active' : ''),
                          onClick: () => {
                            if (pickerIntent === 'talk') {
                              const nextMap = Object.assign({}, talkMap);
                              if (seatKey) nextMap[seatKey] = true;
                              patchPrefs({
                                aiProvider: item.provider,
                                aiModel: item.model,
                                talkBySession: nextMap,
                              });
                            } else {
                              patchPrefs({ aiProvider: item.provider, aiModel: item.model });
                            }
                            setPickerOpen(false);
                            setMenuOpen(false);
                          },
                        },
                        modelLabel(item),
                      ),
                        )
                      : h('div', { className: 'jp-picker-note' }, copy.noModels),
              )
            : null,
          h(NotePanel, {
            open: noteOpen,
            onClose: () => setNoteOpen(false),
            maxImages: prefs.noteMaxImages,
            fontPx: Math.max(11, Math.round(size * 0.13)),
            onHoverLeave: () => setHover(false),
            onPickModel: () => {
              setPickerIntent('model');
              setMenuOpen(true);
              setPickerOpen(true);
            },
          }),
          h(
            'button',
            {
              type: 'button',
              className: 'jp-pet jp-pose-' + pose,
              'aria-label': copy.name,
              onPointerDown,
              onPointerMove,
              onPointerUp,
              onPointerCancel: endDrag,
              onContextMenu,
              onKeyDown,
            },
            h(AnimatedPet, { sprite, still: prefs.still, size, color: prefs.color, store }),
          ),
        );
      }

      return Pet;
    }

    /* ------------------------------------------------------------------ *
     * 7b. Sticky note: free-form text in, organised todos + notes out
     * ------------------------------------------------------------------ */
    /* 测试用快照（只有组件渲染时才会写） */
    let roamObstaclesProbe = null;
    let roamIdleProbe = null;

    const NOTE_KEY = 'dsh-junimo-pet:note:v1';

    const NOTE_DEFAULT = { x: null, y: null, anchor: 'top', home: null, w: 320, h: 470, split: 0.45, text: 84, editArea: 110, hAuto: true };
const NOTE_COLLAPSED = { panel: false, todos: false, notes: false };
    const NOTE_MIN_W = 260;
    const NOTE_MIN_H = 280;

    /* 便签里能粘的图片：最多几张、单张多大（原图存本地，不压缩） */
    const NOTE_MAX_IMAGES = 4;
    const NOTE_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

    function loadNote() {
      const base = { text: '', todos: [], notes: [], images: [], updatedAt: 0, layout: Object.assign({}, NOTE_DEFAULT), collapsed: Object.assign({}, NOTE_COLLAPSED) };
      try {
        const raw = window.localStorage.getItem(NOTE_KEY);
        if (!raw) return base;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return base;
        return {
          text: typeof parsed.text === 'string' ? parsed.text : '',
          todos: Array.isArray(parsed.todos)
            ? parsed.todos
                .filter((item) => item && typeof item.text === 'string')
                .map((item, index) => ({
                  id: typeof item.id === 'string' ? item.id : 't' + index,
                  text: item.text,
                  due: typeof item.due === 'string' ? item.due : null,
                  allDay: item.allDay === true,
                  done: item.done === true,
                }))
            : [],
          notes: Array.isArray(parsed.notes) ? parsed.notes.filter((item) => typeof item === 'string') : [],
          images: Array.isArray(parsed.images)
            ? parsed.images
                .filter((item) => item && typeof item.data === 'string' && /^data:image\//.test(item.data))
                .slice(0, NOTE_MAX_IMAGES)
                .map((item, index) => ({
                  id: typeof item.id === 'string' && item.id ? item.id : 'i' + index,
                  name: typeof item.name === 'string' ? item.name : '',
                  data: item.data,
                  bytes: typeof item.bytes === 'number' && Number.isFinite(item.bytes) ? item.bytes : 0,
                }))
            : [],
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
          collapsed: (() => {
            const raw = parsed.collapsed && typeof parsed.collapsed === 'object' ? parsed.collapsed : {};
            return {
              panel: raw.panel === true,
              todos: raw.todos === true,
              notes: raw.notes === true,
            };
          })(),
          layout: (() => {
            const raw = parsed.layout && typeof parsed.layout === 'object' ? parsed.layout : {};
            const num = (value, fallback) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
            return {
              x: typeof raw.x === 'number' && Number.isFinite(raw.x) ? raw.x : null,
              y: typeof raw.y === 'number' && Number.isFinite(raw.y) ? raw.y : null,
              anchor: raw.anchor === 'bottom' ? 'bottom' : 'top',
              home: (() => {
                if (typeof raw.home === 'number' && Number.isFinite(raw.home)) return raw.home;
                const y0 = typeof raw.y === 'number' && Number.isFinite(raw.y) ? raw.y : null;
                if (y0 == null) return null;
                const h0 = typeof raw.h === 'number' && Number.isFinite(raw.h) ? raw.h : NOTE_DEFAULT.h;
                return raw.anchor === 'bottom' ? y0 + h0 : y0;
              })(),
              w: Math.max(NOTE_MIN_W, num(raw.w, NOTE_DEFAULT.w)),
              h: Math.max(NOTE_MIN_H, num(raw.h, NOTE_DEFAULT.h)),
              split: Math.min(0.8, Math.max(0.2, num(raw.split, NOTE_DEFAULT.split))),
              text: Math.min(400, Math.max(48, num(raw.text, NOTE_DEFAULT.text))),
              editArea: Math.min(400, Math.max(60, num(raw.editArea, NOTE_DEFAULT.editArea))),
              hAuto: raw.hAuto !== false,
            };
          })(),
        };
      } catch (error) {
        return base;
      }
    }

    function saveNote(note) {
      try {
        window.localStorage.setItem(NOTE_KEY, JSON.stringify(note));
        return true;
      } catch (error) {
        /* quota or private mode: the note still works for this session */
        return false;
      }
    }

    /* 模型只认得“本地时间”，UTC 的 ISO 会让它把今天算成昨天 */
    function localStamp(date) {
      const d = date || new Date();
      const pad = (n) => (n < 10 ? '0' + n : String(n));
      const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
      const offset = -d.getTimezoneOffset();
      const sign = offset >= 0 ? '+' : '-';
      const oh = pad(Math.floor(Math.abs(offset) / 60));
      const om = pad(Math.abs(offset) % 60);
      return (
        d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
        ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) +
        ' ' + week + ' (UTC' + sign + oh + ':' + om + ')'
      );
    }

    function normalizeItem(text) {
      return String(text == null ? '' : text)
        .toLowerCase()
        .replace(/[\s\u3000，。、,.!?！？:：;；"'“”‘’()（）\[\]【】\-—~·…]/g, '');
    }

    /* 同一件事的两种写法：一模一样，或者一句包着另一句（如加了“记得”） */
    function sameItem(a, b) {
      const x = normalizeItem(a);
      const y = normalizeItem(b);
      if (!x || !y) return false;
      if (x === y) return true;
      const short = x.length <= y.length ? x : y;
      const long = x.length <= y.length ? y : x;
      return long.indexOf(short) >= 0 && short.length >= Math.max(2, Math.ceil(long.length * 0.6));
    }

    /* 再次整理时：重合的更新，新的追加，已有的勾选状态不丢 */
    /* 手动新增时，列表末尾临时插一行给编辑器用；这个 id 不会存进 note.todos */
    const NEW_TODO_ID = '__new__';

    /* 手动添加的待办用这个 id，跟 AI 带回来的 t<stamp>-<index>-<rand> 区分开 */
    function makeTodoId() {
      return 't' + Date.now() + '-m-' + Math.random().toString(36).slice(2, 6);
    }

    function mergeTodos(existing, incoming, stamp) {
      const out = existing.map((item) => Object.assign({}, item));
      incoming.forEach((item, index) => {
        const text = String((item && item.text) || '').trim();
        if (!text) return;
        const due = (item && item.due) || null;
        const allDay = Boolean(item && item.allDay);
        const hit = out.findIndex((row) => sameItem(row.text, text));
        if (hit >= 0) {
          out[hit] = Object.assign({}, out[hit], due ? { text, due, allDay } : { text });
          return;
        }
        out.push({ id: 't' + stamp + '-' + index + '-' + Math.random().toString(36).slice(2, 6), text, due, allDay, done: false });
      });
      return out;
    }

    function mergeNotes(existing, incoming) {
      const out = existing.slice();
      incoming.forEach((line) => {
        const text = String(line || '').trim();
        if (!text) return;
        if (out.some((row) => sameItem(row, text))) return;
        out.push(text);
      });
      return out;
    }

    function isOverdue(due, now) {
      const at = Date.parse(due);
      return isFinite(at) && at < now;
    }

    /* 紧急的在前、没时间的居中、做完的沉底 */
    function sortTodos(rows) {
      return rows
        .map((row, index) => ({ row, index }))
        .sort((a, b) => {
          if (a.row.done !== b.row.done) return a.row.done ? 1 : -1;
          const ad = a.row.due ? Date.parse(a.row.due) : Number.POSITIVE_INFINITY;
          const bd = b.row.due ? Date.parse(b.row.due) : Number.POSITIVE_INFINITY;
          if (ad !== bd) return ad - bd;
          return a.index - b.index;
        })
        .map((entry) => entry.row);
    }

    /* data:image/png;base64,xxx → { mediaType, data } */
    function splitDataUrl(value) {
      const text = String(value || '');
      const at = text.indexOf(',');
      const head = at > 0 ? text.slice(0, at) : '';
      const match = /^data:([^;,]+)/.exec(head);
      return { mediaType: match ? match[1] : '', data: at > 0 ? text.slice(at + 1) : '' };
    }

    function organizeNote(text, provider, model, images) {
      if (typeof fetch !== 'function') return Promise.resolve({ ok: false, reason: 'no-fetch', todos: [], notes: [] });
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      let aborted = false;
      const timer = controller
        ? window.setTimeout(() => {
            aborted = true;
            controller.abort();
          }, 150000)
        : null;
      let request;
      try {
        request = fetch(HOST_API + '/organize', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            text,
            provider,
            model,
            images: Array.isArray(images) ? images : [],
            now: new Date().toISOString(),
            local: localStamp(),
            tomorrow: localStamp(new Date(Date.now() + 86400000)),
          }),
          signal: controller ? controller.signal : undefined,
        });
      } catch (error) {
        if (timer) window.clearTimeout(timer);
        return Promise.resolve({ ok: false, reason: 'network', todos: [], notes: [] });
      }
      return Promise.resolve(request)
        .then((res) => (res && res.ok ? res.json() : null))
        .then((data) => {
          if (timer) window.clearTimeout(timer);
          return data || { ok: false, reason: 'bad-response', todos: [], notes: [] };
        })
        .catch((error) => {
          if (timer) window.clearTimeout(timer);
          return { ok: false, reason: aborted ? 'timeout' : 'network', message: String((error && error.message) || ''), todos: [], notes: [] };
        });
    }

    /* "3 小时后" / "已过期 12 分钟" — recomputed every second while open */
    function dayCountdown(due, now) {
      const at = Date.parse(due);
      if (!isFinite(at)) return '';
      const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const days = Math.round((startOf(new Date(at)) - startOf(new Date(now))) / 86400000);
      if (days === 0) return '全天';
      return days > 0 ? days + '天后' : '超' + -days + '天';
    }

    function countdownOf(due, now, allDay) {
      if (!due) return '';
      if (allDay) return dayCountdown(due, now);
      const at = Date.parse(due);
      if (!isFinite(at)) return '';
      const overdue = at < now;
      let diff = overdue ? now - at : at - now;
      const secs = Math.round(diff / 1000);
      let label;
      if (secs < 60) label = secs + '秒';
      else if (secs < 3600) label = Math.floor(secs / 60) + '分' + (secs % 60) + '秒';
      else if (secs < 86400) label = Math.floor(secs / 3600) + '时' + Math.floor((secs % 3600) / 60) + '分';
      else label = Math.floor(secs / 86400) + '天' + Math.floor((secs % 86400) / 3600) + '时';
      return overdue ? '超' + label : label + '后';
    }

    function dueText(due, allDay) {
      const at = Date.parse(due);
      if (!isFinite(at)) return '';
      const d = new Date(at);
      const pad = (n) => (n < 10 ? '0' + n : String(n));
      const today = new Date();
      const sameDay = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
      const day = sameDay ? '今天' : d.getMonth() + 1 + '月' + d.getDate() + '日';
      if (allDay) return day + ' · 全天';
      return day + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }

    function copyText(text) {
      const value = String(text || '');
      if (!value) return Promise.resolve(false);
      try {
        if (navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          return navigator.clipboard.writeText(value).then(() => true).catch(() => fallbackCopy(value));
        }
      } catch (error) {
        /* fall through */
      }
      return Promise.resolve(fallbackCopy(value));
    }

    function fallbackCopy(value) {
      try {
        const area = document.createElement('textarea');
        area.value = value;
        area.setAttribute('readonly', 'readonly');
        area.style.position = 'fixed';
        area.style.top = '-1000px';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand && document.execCommand('copy');
        area.remove();
        return Boolean(ok);
      } catch (error) {
        return false;
      }
    }

    /* 卡片上的「复制」只复制摘要本身：一句话 + 要点，一行一条 */
    function recapText(line, items, title) {
      /* 复制成 Markdown：会话名加粗当标题，要点用 - 列表，粘到聊天框/笔记里直接能渲染 */
      const head = String(line == null ? '' : line).trim();
      const name = String(title == null ? '' : title).trim();
      const bullets = (Array.isArray(items) ? items : [])
        .map((p) => String(p == null ? '' : p).trim())
        .filter(Boolean)
        .map((p) => '- ' + p);
      const out = [];
      if (name) out.push('**' + name + '**', '');
      if (head) out.push(head, '');
      out.push(...bullets);
      return out.join('\n').trim();
    }

    /* <input type="datetime-local"> 只认本地时间，不带时区 */
    function toLocalInput(iso) {
      const at = Date.parse(iso);
      if (!isFinite(at)) return '';
      const d = new Date(at);
      const pad = (n) => (n < 10 ? '0' + n : String(n));
      return (
        d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
        'T' + pad(d.getHours()) + ':' + pad(d.getMinutes())
      );
    }

    function fromLocalInput(value) {
      const text = String(value == null ? '' : value).trim();
      if (!text) return null;
      const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
      if (dateOnly) {
        const local = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 0, 0, 0, 0);
        return isNaN(local.getTime()) ? null : local.toISOString();
      }
      const at = Date.parse(text);
      if (!isFinite(at)) return null;
      return new Date(at).toISOString();
    }

    function NotePanel({ open, onClose, fontPx, onHoverLeave, onPickModel, maxImages }) {
      const imageLimit = Math.max(1, Math.min(9, Number(maxImages) || NOTE_MAX_IMAGES));
      const [note, setNote] = React.useState(loadNote);
      const [busy, setBusy] = React.useState(false);
      const [error, setError] = React.useState('');
      const [needModel, setNeedModel] = React.useState(false);
      const [now, setNow] = React.useState(Date.now());
      const [ready, setReady] = React.useState(false);
      const [editing, setEditing] = React.useState(null);
      const [draft, setDraft] = React.useState('');
      const [draftDue, setDraftDue] = React.useState('');
      const [dueTip, setDueTip] = React.useState(null);
      const todosSecRef = React.useRef(null);
      const notesSecRef = React.useRef(null);
      const frozenRef = React.useRef({ todos: 0, notes: 0 });
      /* 折叠状态下手动拖出来的高度：只活在当前这次折叠里，绝不写回 layout.h */
      const [collapsedH, setCollapsedH] = React.useState(0);
      const collapsedHRef = React.useRef(0);
      const applyCollapsedH = (value) => {
        collapsedHRef.current = value;
        setCollapsedH(value);
      };
      const [draftAllDay, setDraftAllDay] = React.useState(false);
      const [itemMenu, setItemMenu] = React.useState(null);
      const [copied, setCopied] = React.useState('');
      const [imageHint, setImageHint] = React.useState('');
      /* 看大图：{ index, zoom, x, y }；点缩略图打开，能缩放、拖动、左右切换 */
      const [viewer, setViewer] = React.useState(null);
      const viewPicRef = React.useRef(null);
      const viewPan = React.useRef(null);
      const [confirming, setConfirming] = React.useState('');
      const confirmTimer = React.useRef(0);
      const panelRef = React.useRef(null);
      const bodyRef = React.useRef(null);
      const noteRef = React.useRef(note);

      noteRef.current = note;

      const layout = note.layout;

      const update = (patch) => {
        setNote((current) => {
          const next = Object.assign({}, current, patch);
          noteRef.current = next;
          saveNote(next);
          return next;
        });
      };
      /* dragging/resizing runs per pointermove: state only, disk on release */
      const updateQuiet = (patch) => {
        setNote((current) => {
          const next = Object.assign({}, current, patch);
          noteRef.current = next;
          return next;
        });
      };

      /* 图片：粘进来就原样存（data URL，不压缩）；删掉的时候把数据一起删掉，不占地方 */
      const addImages = (files) => {
        const list = Array.isArray(files) ? files.filter(Boolean) : [];
        if (!list.length) return;
        const room = imageLimit - (noteRef.current.images || []).length;
        if (room <= 0) {
          setImageHint('最多放 ' + imageLimit + ' 张图片，先删掉一张再粘');
          return;
        }
        const take = list.slice(0, room);
        const slots = new Array(take.length);
        let left = take.length;
        const commit = () => {
          const added = slots.filter(Boolean);
          if (!added.length) {
            setImageHint('');
            return;
          }
          const next = Object.assign({}, noteRef.current, {
            images: (noteRef.current.images || []).concat(added),
          });
          noteRef.current = next;
          setNote(next);
          /* 原图可能很大，本地存不下就只留内存里这一份（这次仍能整理） */
          const saved = saveNote(next);
          const dropped = list.length - take.length;
          setImageHint(
            dropped > 0
              ? '最多放 ' + imageLimit + ' 张图片，多出来的没收'
              : saved
                ? ''
                : '图片太大，存不进浏览器本地，关掉便签就没了',
          );
        };
        take.forEach((file, index) => {
          const type = String((file && file.type) || '');
          if (NOTE_IMAGE_TYPES.indexOf(type) < 0) {
            left -= 1;
            if (left === 0) commit();
            return;
          }
          try {
            const reader = new window.FileReader();
            reader.onload = () => {
              const url = String(reader.result || '');
              if (/^data:image\//.test(url)) {
                slots[index] = {
                  id: 'i' + Date.now() + '-' + index + '-' + Math.random().toString(36).slice(2, 6),
                  name: String((file && file.name) || ''),
                  data: url,
                  bytes: Number(file && file.size) || 0,
                };
              }
              left -= 1;
              if (left === 0) commit();
            };
            reader.onerror = () => {
              left -= 1;
              if (left === 0) commit();
            };
            reader.readAsDataURL(file);
          } catch (error) {
            left -= 1;
            if (left === 0) commit();
          }
        });
      };

      const removeImage = (id) => {
        const next = Object.assign({}, noteRef.current, {
          images: (noteRef.current.images || []).filter((item) => item.id !== id),
        });
        noteRef.current = next;
        setNote(next);
        setImageHint(saveNote(next) ? '' : '存不进浏览器本地，刷新就没了');
        setViewer((v) => {
          if (!v) return v;
          const list = next.images || [];
          if (!list.length) return null;
          return Object.assign({}, v, { index: Math.min(v.index, list.length - 1) });
        });
      };

      /* ---- 看大图 ---- */
      const clampZoom = (z) => Math.min(8, Math.max(0.25, z));
      const stepViewer = (dir) => {
        setViewer((v) => {
          if (!v) return v;
          const list = noteRef.current.images || [];
          if (list.length < 2) return v;
          const next = (v.index + dir + list.length) % list.length;
          return { index: next, zoom: 1, x: 0, y: 0 };
        });
      };
      const zoomViewer = (factor) => {
        setViewer((v) => (v ? Object.assign({}, v, { zoom: clampZoom(v.zoom * factor) }) : v));
      };
      const startViewPan = (event) => {
        if (!viewer) return;
        if (event.button != null && event.button !== 0) return;
        viewPan.current = { x: event.clientX, y: event.clientY, ox: viewer.x, oy: viewer.y };
        if (typeof event.preventDefault === 'function') event.preventDefault();
        if (typeof event.currentTarget.setPointerCapture === 'function') {
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch (error) {
            /* ignore */
          }
        }
      };
      const moveViewPan = (event) => {
        const start = viewPan.current;
        if (!start) return;
        setViewer((v) =>
          v ? Object.assign({}, v, { x: start.ox + (event.clientX - start.x), y: start.oy + (event.clientY - start.y) }) : v,
        );
      };
      const endViewPan = () => {
        viewPan.current = null;
      };

      /* 滚轮缩放：React 的 wheel 是被动监听，拦不住页面滚动，所以挂原生监听 */
      React.useEffect(() => {
        if (!viewer) return undefined;
        const node = viewPicRef.current;
        if (!node || typeof node.addEventListener !== 'function') return undefined;
        const onWheel = (event) => {
          if (typeof event.preventDefault === 'function') event.preventDefault();
          const factor = event.deltaY < 0 ? 1.2 : 1 / 1.2;
          setViewer((v) => (v ? Object.assign({}, v, { zoom: clampZoom(v.zoom * factor) }) : v));
        };
        node.addEventListener('wheel', onWheel, { passive: false });
        return () => node.removeEventListener('wheel', onWheel);
      }, [viewer ? viewer.index : -1]);

      /* 键盘：← → 换图，Esc 关掉 */
      React.useEffect(() => {
        if (!viewer) return undefined;
        const onKey = (event) => {
          const key = event && event.key;
          if (key === 'Escape') setViewer(null);
          else if (key === 'ArrowLeft') stepViewer(-1);
          else if (key === 'ArrowRight') stepViewer(1);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [viewer ? viewer.index : -1, viewer ? true : false]);

      /* 粘贴：剪贴板里有图片就收下（纯文字照常粘） */
      const onPasteImages = (event) => {
        const data = event && event.clipboardData;
        if (!data) return;
        const files = [];
        const items = data.items ? Array.prototype.slice.call(data.items) : [];
        items.forEach((item) => {
          if (!item || item.kind !== 'file') return;
          if (!/^image\//.test(String(item.type || ''))) return;
          const file = typeof item.getAsFile === 'function' ? item.getAsFile() : null;
          if (file) files.push(file);
        });
        if (!files.length && data.files && data.files.length) {
          Array.prototype.slice.call(data.files).forEach((file) => {
            if (file && /^image\//.test(String(file.type || ''))) files.push(file);
          });
        }
        if (!files.length) return;
        if (typeof event.preventDefault === 'function') event.preventDefault();
        addImages(files);
      };

      /* 位置只记「钉住哪条边 + 那条边的坐标」。
         便签在屏幕上半部分就钉顶边、下半部分就钉底边：
         钉顶边时展开/收起只让底边走，钉底边时只让顶边走——所以放在上面就待在上面，
         放在下面就待在下面，折叠区域、收起、展开都不会自己跑位。
         只有内容高到放不下时，才让被钉的那条边让步（顶边放不下 → 整体上移贴住屏幕底）。 */
      const barHeight = () => (frozenRef.current.barH > 0 ? frozenRef.current.barH : 40);
      const vhNow = () => window.innerHeight || 800;
      const anchorOf = (lay) => ((lay && lay.anchor === 'bottom') ? 'bottom' : 'top');
      const homeOf = (target) => {
        const lay = target || layout;
        const vh = vhNow();
        const fallbackTop = lay.y == null ? 12 : lay.y;
        const fallbackH = lay.h == null ? NOTE_DEFAULT.h : lay.h;
        const raw = typeof lay.home === 'number' && Number.isFinite(lay.home)
          ? lay.home
          : anchorOf(lay) === 'bottom'
            ? fallbackTop + fallbackH
            : fallbackTop;
        return Math.max(0, Math.min(Math.round(raw), vh));
      };
      /* 按「钉住的边」和高度算出顶端 */
      const placeAt = (height, anchor, home) => {
        const vh = vhNow();
        const h = Math.max(1, Math.round(height));
        const top = anchor === 'bottom' ? home - h : home;
        return Math.round(Math.max(0, Math.min(top, Math.max(0, vh - h))));
      };
      /* 拖动/缩放之后重新定锚：看面板中心落在上半还是下半 */
      const anchorFor = (top, height) => (top + Math.max(1, height) / 2 < vhNow() / 2 ? 'top' : 'bottom');
      const homeFor = (top, height, anchor) =>
        Math.round(anchor === 'bottom' ? top + Math.max(1, height) : top);

      /* visibleH：面板此刻实际占的高度。折叠时它比 layout.h 小得多，
         用 layout.h 去卡 y 会让折叠后的面板停在高处、拖不下去 */
      const clampLayout = (next, visibleH) => {
        const vw = window.innerWidth || 1200;
        const vh = window.innerHeight || 800;
        const w = Math.min(Math.max(NOTE_MIN_W, next.w), Math.max(NOTE_MIN_W, vw - 8));
        const h = Math.min(Math.max(NOTE_MIN_H, next.h), Math.max(NOTE_MIN_H, vh - 8));
        const x = Math.min(Math.max(0, next.x), Math.max(0, vw - w));
        const shown = visibleH == null || !isFinite(visibleH) ? h : Math.min(h, Math.max(40, visibleH));
        const y = Math.min(Math.max(0, next.y), Math.max(0, vh - shown));
        const text = Math.min(Math.max(48, next.text == null ? NOTE_DEFAULT.text : next.text), Math.max(48, h - 220));
        const editArea = Math.min(Math.max(60, next.editArea == null ? NOTE_DEFAULT.editArea : next.editArea), Math.max(60, h - 180));
        return {
          x,
          y,
          w,
          h,
          anchor: next.anchor === 'bottom' ? 'bottom' : 'top',
          home: Math.max(0, Math.min(
            Math.round(typeof next.home === 'number' && Number.isFinite(next.home) ? next.home : y + shown),
            vh,
          )),
          split: Math.min(0.8, Math.max(0.2, next.split)),
          text,
          editArea,
          hAuto: next.hAuto !== false,
        };
      };

      const [vhTick, setVhTick] = React.useState(0);
      React.useEffect(() => {
        if (!open) return undefined;
        const onResize = () => setVhTick((n) => n + 1);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
      }, [open]);

      /* 兜底：按真实渲染出来的盒子把顶端摆到锚点算出的位置。
         useLayoutEffect 在绘制前修正，看不到跳动 */
      React.useLayoutEffect(() => {
        if (!open) return;
        const c = (note && note.collapsed) || NOTE_COLLAPSED;
        const el = panelRef.current;
        if (!el || typeof el.getBoundingClientRect !== 'function') return;
        const box = el.getBoundingClientRect();
        const vh = window.innerHeight || 800;
        if (!box || !isFinite(box.height) || box.height <= 0) return;
        const current = note.layout || NOTE_DEFAULT;
        const barOnly = c.panel === true;
        if (barOnly) frozenRef.current.barH = Math.round(box.height);
        const measured = barOnly ? Math.round(box.height) : Math.min(Math.round(box.height), vh - 8);
        const want = placeAt(measured, anchorOf(current), homeOf(current));
        const patch = {};
        if (!barOnly && box.height > vh - 8) patch.h = Math.max(NOTE_MIN_H, vh - 8);
        if (Math.abs(want - Math.round(box.top)) > 1) patch.y = want;
        if (!Object.keys(patch).length) return;
        if (patch.y === current.y && patch.h === current.h) return;
        updateQuiet({ layout: clampLayout(Object.assign({}, current, patch), measured) });
      }, [open, vhTick, note && note.collapsed, note && note.layout && note.layout.y, note && note.layout && note.layout.h]);

      React.useEffect(() => {
        if (!open) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
      }, [open]);

      /* first open: sit next to the pet; afterwards use the saved rectangle */
      React.useEffect(() => {
        if (!open) {
          setReady(false);
          return;
        }
        const panel = panelRef.current;
        if (!panel) return;
        if (typeof layout.x === 'number' && typeof layout.y === 'number') {
          const fixed = clampLayout(layout);
          setReady(true);
          if (fixed.x !== layout.x || fixed.y !== layout.y || fixed.w !== layout.w || fixed.h !== layout.h) update({ layout: fixed });
          return;
        }
        const pet = document.querySelector('[data-junimo-pet="root"]');
        const box = panel.getBoundingClientRect();
        if (!pet || !box.width) {
          setReady(true);
          return;
        }
        const pb = pet.getBoundingClientRect();
        const spot = placeNear(pb, box.width || layout.w, box.height || layout.h, ['left', 'up', 'right', 'down'], 12);
        const next = clampLayout({ x: spot.left, y: spot.top, w: layout.w, h: layout.h, split: layout.split });
        update({ layout: next });
        setReady(true);
      }, [open]);

      /* any click outside the item menu closes it */
      React.useEffect(() => {
        if (!itemMenu) return;
        const close = (event) => {
          const target = event && event.target;
          /* 点在菜单里（编辑 / 删除）不能算“点外面”：
             捕获阶段先关菜单会把按钮从 DOM 里摘掉，随后的 click 就落空了 */
          if (target && target.closest && target.closest('.jp-note-menu')) return;
          setItemMenu(null);
        };
        window.addEventListener('pointerdown', close, true);
        return () => window.removeEventListener('pointerdown', close, true);
      }, [itemMenu]);

      const beginPointer = (event, onMove, onEnd) => {
        event.preventDefault();
        event.stopPropagation();
        const startX = event.clientX;
        const startY = event.clientY;
        const move = (e) => onMove(e, startX, startY);
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          if (onEnd) onEnd();
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      };

      /* a panel that has never been placed sits at the fallback corner */
      const anchored = () =>
        Object.assign({}, layout, { x: layout.x == null ? 12 : layout.x, y: layout.y == null ? 12 : layout.y });

      const measurePanel = () => {
        if (!panelRef.current || typeof panelRef.current.getBoundingClientRect !== 'function') return 0;
        const box = panelRef.current.getBoundingClientRect();
        return box && isFinite(box.height) ? Math.round(box.height) : 0;
      };

      const measureSec = (el) => {
        if (!el || typeof el.getBoundingClientRect !== 'function') return 0;
        const box = el.getBoundingClientRect();
        return box && isFinite(box.height) ? Math.round(box.height) : 0;
      };

      const toggleCollapsed = (key) => {
        const current = (noteRef.current && noteRef.current.collapsed) || {};
        const layoutNow = (noteRef.current && noteRef.current.layout) || NOTE_DEFAULT;
        /* 折叠前把两块的真实高度记下来，另一块才好保持原样；
           已经收起的块量到的是标题条，不能拿它覆盖原高度 */
        const measuredTodos = measureSec(todosSecRef.current);
        const measuredNotes = measureSec(notesSecRef.current);
        if (current.todos !== true && measuredTodos > 0) frozenRef.current.todos = measuredTodos;
        if (current.notes !== true && measuredNotes > 0) frozenRef.current.notes = measuredNotes;
        applyCollapsedH(0);
        const nextCollapsed = Object.assign({}, NOTE_COLLAPSED, current, { [key]: !current[key] });
        const stillShrunk =
          nextCollapsed.panel === true || nextCollapsed.todos === true || nextCollapsed.notes === true;
        /* 每次折叠/展开都先回到“高度跟随内容”，拖过边框再交回手动 */
        const nextLayout = Object.assign({}, layoutNow, { hAuto: true });
        /* 展开后如果面板会以固定高度出现，就按那个高度把位置拉回屏内；
           只有“高度完全跟随内容”时才不用管（那时面板自己就是内容高度） */
        const willBeFixed = !stillShrunk || nextLayout.hAuto === false;
        /* 新高度已知就立刻摆好：底边不动、只动顶端（收起往下收、展开往上长）。
           自动高度交给渲染后的兜底（useLayoutEffect，绘制前就位） */
        const knownH = stillShrunk
          ? collapsedHRef.current > 0
            ? collapsedHRef.current
            : nextCollapsed.panel === true
              ? barHeight()
              : null
          : nextLayout.h;
        if (knownH != null) nextLayout.y = placeAt(knownH, anchorOf(nextLayout), homeOf(nextLayout));
        update({
          collapsed: nextCollapsed,
          layout: willBeFixed ? clampLayout(nextLayout, stillShrunk ? barHeight() : undefined) : nextLayout,
        });
      };

      const startDrag = (event) => {
        if (event.button != null && event.button !== 0) return;
        if (event.target && event.target.closest && event.target.closest('button')) return;
        const from = anchored();
        /* 可见高度必须是「现在真的有多高」，不是 layout.h：
           折叠过区域之后 layout.h 还是展开时的高度，拿它算边界会把面板卡住 */
        const visibleH = measurePanel() || collapsedHRef.current || from.h;
        let moved = false;
        beginPointer(
          event,
          (e, sx, sy) => {
            if (!moved) {
              if (Math.abs(e.clientX - sx) <= 3 && Math.abs(e.clientY - sy) <= 3) return;
              moved = true;
            }
            const vh = window.innerHeight || 800;
            const barH = barHeight();
            const dx = e.clientX - sx;
            const dy = e.clientY - sy;
            const top = Math.max(0, Math.min(from.y + dy, Math.max(0, vh - visibleH)));
            const anchor = anchorFor(top, visibleH);
            const home = homeFor(top, visibleH, anchor);
            updateQuiet({
              layout: clampLayout(Object.assign({}, from, { x: from.x + dx, y: top, anchor, home }), visibleH),
            });
          },
          () => {
            saveNote(noteRef.current);
            if (!moved) toggleCollapsed('panel');
          },
        );
      };

      const startResize = (dir) => (event) => {
        if (event.button != null && event.button !== 0) return;
        const from = anchored();
        const collapsedNow = (noteRef.current && noteRef.current.collapsed) || NOTE_COLLAPSED;
        const shrunk = collapsedNow.panel === true || collapsedNow.todos === true || collapsedNow.notes === true;
        /* 折叠时面板是 auto 高度，先把当前真实高度量下来，拖动才有基准 */
        let baseH = from.h;
        if (shrunk) {
          /* 折叠态拖出来的高度只是临时值，绝不能覆盖展开时的 layout.h */
          baseH = collapsedHRef.current || measurePanel() || from.h;
        } else if (from.hAuto !== false) {
          const measured = measurePanel();
          if (measured > 0) baseH = measured;
        }
        beginPointer(
          event,
          (e, sx, sy) => {
            const dx = e.clientX - sx;
            const dy = e.clientY - sy;
            let { x, y, w } = from;
            let h = baseH;
            const vhNow = window.innerHeight || 800;
            const barH = barHeight();
            if (dir.indexOf('e') >= 0) w = from.w + dx;
            if (dir.indexOf('s') >= 0) h = baseH + dy;
            if (dir.indexOf('w') >= 0) {
              w = from.w - dx;
              x = from.x + dx;
            }
            if (dir.indexOf('n') >= 0) {
              h = baseH - dy;
              y = from.y + dy;
            }
            if (w < NOTE_MIN_W) {
              if (dir.indexOf('w') >= 0) x = from.x + (from.w - NOTE_MIN_W);
              w = NOTE_MIN_W;
            }
            if (h < NOTE_MIN_H) {
              if (dir.indexOf('n') >= 0) y = from.y + (baseH - NOTE_MIN_H);
              h = NOTE_MIN_H;
            }
            const top = Math.max(0, Math.min(Math.round(y), Math.max(0, vhNow - h)));
            const anchor = anchorFor(top, h);
            const home = homeFor(top, h, anchor);
            if (shrunk) {
              applyCollapsedH(h);
              updateQuiet({
                layout: clampLayout(Object.assign({}, from, { x, y: top, w, anchor, home }), h),
              });
            } else {
              updateQuiet({
                layout: clampLayout({ x, y: top, w, h, anchor, home, split: from.split, hAuto: false }),
              });
            }
          },
          () => saveNote(noteRef.current),
        );
      };

      const startTextResize = (event) => {
        const from = Object.assign({}, layout);
        const base = from.text == null ? NOTE_DEFAULT.text : from.text;
        beginPointer(
          event,
          (e, sx, sy) => {
            const next = Math.min(Math.max(48, base + (e.clientY - sy)), Math.max(48, from.h - 220));
            updateQuiet({ layout: clampLayout(Object.assign({}, from, { text: next })) });
          },
          () => saveNote(noteRef.current),
        );
      };

      const startEditAreaResize = (event) => {
        const from = Object.assign({}, layout);
        const base = from.editArea == null ? NOTE_DEFAULT.editArea : from.editArea;
        beginPointer(
          event,
          (e, sx, sy) => {
            const next = Math.min(Math.max(60, base + (e.clientY - sy)), Math.max(60, from.h - 180));
            updateQuiet({ layout: clampLayout(Object.assign({}, from, { editArea: next })) });
          },
          () => saveNote(noteRef.current),
        );
      };

      const startSplit = (event) => {
        const body = bodyRef.current;
        if (!body || typeof body.getBoundingClientRect !== 'function') return;
        const rect = body.getBoundingClientRect();
        if (!rect.height) return;
        beginPointer(
          event,
          (e) => {
            const fraction = (e.clientY - rect.top) / rect.height;
            updateQuiet({ layout: clampLayout(Object.assign({}, layout, { split: fraction })) });
          },
          () => saveNote(noteRef.current),
        );
      };

      const run = () => {
        const text = note.text.trim();
        const images = (note.images || [])
          .map((item) => {
            const parts = splitDataUrl(item.data);
            return { mediaType: parts.mediaType, data: parts.data, name: item.name || '' };
          })
          .filter((item) => item.mediaType && item.data);
        if ((!text && !images.length) || busy) return;
        /* 每次都现读：从「去选模型」里刚选完，回来点整理要能立刻用上 */
        const picked = loadPrefs();
        if (!picked.aiProvider || !picked.aiModel) {
          setError('还没选模型：右键菜单 →「模型」里挑一个，再回来整理');
          setNeedModel(true);
          return;
        }
        setBusy(true);
        setError('');
        setNeedModel(false);
        organizeNote(text, picked.aiProvider, picked.aiModel, images).then((result) => {
          setBusy(false);
          if (!result || !result.ok) {
            const reason = (result && result.reason) || 'error';
            const tail = result && result.message ? String(result.message).slice(0, 60) : '';
            setError(
              reason === 'no-model'
                ? '没有可用的模型'
                : reason === 'timeout'
                  ? '模型超时了，换个小一点的模型试试'
                  : reason === 'no-vision'
                    ? '这个模型看不了图片：换一个能识图的模型，或者先把图片删掉'
                    : reason === 'no-attachments'
                      ? '这个版本的 DSH 还不能把图片发给模型，先把图片删掉吧'
                      : reason === 'too-big'
                        ? '图片太大了，换一张小一点的'
                        : reason === 'bad-image'
                          ? '图片读不出来' + (tail ? '：' + tail : '')
                          : '整理失败：' + reason + (tail ? ' · ' + tail : ''),
            );
            return;
          }
          const stamp = Date.now();
          update({
            todos: mergeTodos(note.todos, result.todos || [], stamp),
            notes: mergeNotes(note.notes, result.notes || []),
            updatedAt: stamp,
          });
        });
      };

      /* 清空是危险操作：第一下只是把按钮变成“确认清空”，4 秒内再点才真的清 */
      const askClear = (which) => {
        if (confirming === which) {
          window.clearTimeout(confirmTimer.current);
          setConfirming('');
          if (which === 'todos') update({ todos: [] });
          else update({ notes: [] });
          return;
        }
        setConfirming(which);
        window.clearTimeout(confirmTimer.current);
        confirmTimer.current = window.setTimeout(() => setConfirming(''), 4000);
      };

      const flash = (which) => {
        setCopied(which);
        window.setTimeout(() => setCopied(''), 1200);
      };

      /* Markdown 任务列表：- [x] 已完成 / - [ ] 未完成 */
      const todosText = () =>
        sortTodos(note.todos)
          .map(
            (item) =>
              '- ' +
              (item.done ? '[x] ' : '[ ] ') +
              item.text +
              (item.due ? ' · ' + dueText(item.due, item.allDay) : ''),
          )
          .join('\n');

      /* 空列表就别动剪贴板了：不然会把人原本复制的东西清掉 */
      const copyTodos = () => {
        const text = todosText();
        return text ? copyText(text).then((ok) => ok && flash('todos')) : Promise.resolve(false);
      };
      const copyNotes = () => {
        const text = note.notes
          .map((t) => String(t == null ? '' : t).trim())
          .filter(Boolean)
          .map((t) => '- ' + t)
          .join('\n');
        return text ? copyText(text).then((ok) => ok && flash('notes')) : Promise.resolve(false);
      };

      const startEdit = (kind, id) => {
        if (kind === 'todo') {
          /* id 为 null = 手动新增一条 */
          const row = (id == null ? {} : note.todos.find((item) => item.id === id)) || {};
          setDraft(String(row.text == null ? '' : row.text));
          const whole = row.allDay === true;
          setDraftAllDay(whole);
          setDraftDue(whole ? toLocalInput(row.due).slice(0, 10) : toLocalInput(row.due));
        } else {
          /* 记事是一整块，编辑的是全部内容 */
          setDraft(note.notes.join('\n'));
          setDraftDue('');
          setDraftAllDay(false);
        }
        setEditing({ kind, id });
        setItemMenu(null);
      };

      const cancelEdit = () => {
        setEditing(null);
        setDraft('');
        setDraftDue('');
        setDraftAllDay(false);
      };

      const commitEdit = () => {
        if (!editing) return;
        if (editing.kind === 'todo') {
          const text = draft.trim();
          if (!text) {
            cancelEdit();
            return;
          }
          const due = fromLocalInput(draftDue);
          const allDay = Boolean(due) && draftAllDay;
          if (editing.id == null) {
            /* 手动新增：排在最后，默认未完成 */
            update({ todos: note.todos.concat([{ id: makeTodoId(), text, due, allDay, done: false }]) });
          } else {
            update({
              todos: note.todos.map((item) =>
                item.id === editing.id ? Object.assign({}, item, { text, due, allDay }) : item,
              ),
            });
          }
        } else {
          const lines = draft
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean);
          update({ notes: lines });
        }
        cancelEdit();
      };

      const removeItem = (kind, id) => {
        if (kind === 'todo') update({ todos: note.todos.filter((item) => item.id !== id) });
        else update({ notes: [] });
        setItemMenu(null);
      };

      if (!open) return null;

      const collapsed = note.collapsed || NOTE_COLLAPSED;
      const panelCollapsed = collapsed.panel === true;
      const todosCollapsed = collapsed.todos === true;
      const notesCollapsed = collapsed.notes === true;
      const shrinkToFit = panelCollapsed || todosCollapsed || notesCollapsed;
      /* 面板高度是否跟随内容：折叠时默认跟随，用户一旦拖过边框就交给他自己定 */
      /* 手动拖过边框（折叠态）就不再跟随内容，剩下的区块占满 */
      const autoHeight = shrinkToFit && layout.hAuto !== false && collapsedH === 0;
      const frozen = frozenRef.current;
      /* 折叠后，另一块保持折叠前的高度；面板高度固定时则让它占满 */
      const keepTodos = autoHeight && frozen.todos > 0 ? { flex: '0 0 ' + frozen.todos + 'px' } : { flex: '1 1 auto' };
      const keepNotes = autoHeight && frozen.notes > 0 ? { flex: '0 0 ' + frozen.notes + 'px' } : { flex: '1 1 auto' };

      const visibleTodos = sortTodos(Array.isArray(note.todos) ? note.todos : []);
      const addingTodo = Boolean(editing && editing.kind === 'todo' && editing.id == null);
      const todoRows = addingTodo
        ? visibleTodos.concat([{ id: NEW_TODO_ID, text: '', done: false, due: null, allDay: false }])
        : visibleTodos;

      const style = {
        position: 'fixed',
        left: (layout.x == null ? 12 : layout.x) + 'px',
        top: (layout.y == null ? 12 : layout.y) + 'px',
        width: layout.w + 'px',
        height: autoHeight
          ? 'auto'
          : shrinkToFit && collapsedH > 0
            ? collapsedH + 'px'
            : layout.h + 'px',
        fontSize: fontPx + 'px',
        visibility: ready ? 'visible' : 'hidden',
      };

      /* 待办编辑：文字 + 日期时间一起改 */
      const todoEditor = () =>
        h(
          'span',
          {
            className: 'jp-note-editing',
            onKeyDown: (e) => {
              if (e.key === 'Enter') commitEdit();
              if (e.key === 'Escape') cancelEdit();
            },
            onBlur: (e) => {
              const next = e.relatedTarget;
              if (next && e.currentTarget.contains(next)) return;
              commitEdit();
            },
          },
          h('input', {
            className: 'jp-note-edit',
            value: draft,
            autoFocus: true,
            onChange: (e) => setDraft(e.target.value),
          }),
          h('input', {
            type: draftAllDay ? 'date' : 'datetime-local',
            className: 'jp-note-edit-time',
            value: draftDue,
            onChange: (e) => setDraftDue(e.target.value),
            title: '留空表示没有具体时间',
          }),
          h(
            'label',
            { className: 'jp-note-allday', title: '勾上就是“这一天”，不落到具体几点' },
            h('input', {
              type: 'checkbox',
              className: 'jp-note-allday-box',
              checked: draftAllDay,
              onChange: (e) => {
                const next = e.target.checked;
                setDraftAllDay(next);
                setDraftDue((value) => {
                  const text = String(value == null ? '' : value);
                  if (!text) return text;
                  if (next) return text.slice(0, 10);
                  return text.length > 10 ? text : text + 'T00:00';
                });
              },
            }),
            '全天',
          ),
        );

      /* 记事编辑：整块内容一起改，一行一条 */
      const notesEditor = () =>
        h(
          'div',
          {
            className: 'jp-note-editing-block',
            onKeyDown: (e) => {
              if (e.key === 'Escape') cancelEdit();
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) commitEdit();
            },
          },
          h(
            'div',
            { className: 'jp-note-editwrap' },
            h('textarea', {
              className: 'jp-note-edit-area',
              value: draft,
              autoFocus: true,
              spellCheck: false,
              style: { height: (layout.editArea == null ? NOTE_DEFAULT.editArea : layout.editArea) + 'px' },
              onChange: (e) => setDraft(e.target.value),
            }),
            h('div', { className: 'jp-note-grip', onPointerDown: startEditAreaResize, title: '拖动调整高度' }),
          ),
          h(
            'div',
            { className: 'jp-note-editing-actions' },
            h('button', { type: 'button', className: 'jp-note-btn jp-note-mini', onClick: commitEdit }, '保存'),
            h('button', { type: 'button', className: 'jp-note-clear jp-note-mini', onClick: cancelEdit }, '取消'),
          ),
        );

      const openMenu = (kind, id, event) => {
        event.preventDefault();
        event.stopPropagation();
        setItemMenu({ kind, id, x: event.clientX, y: event.clientY });
      };

      return h(
        'div',
        {
          className: 'jp-note',
          ref: panelRef,
          'data-junimo-note': '',
          style,
          onPointerDown: (e) => e.stopPropagation(),
          onPointerEnter: () => {
            if (typeof onHoverLeave === 'function') onHoverLeave();
          },
        },
        dueTip
          ? h(
              'div',
              {
                className: 'jp-note-tip',
                style: { left: dueTip.x + 14 + 'px', top: Math.max(4, dueTip.y - 28) + 'px' },
              },
              dueTip.text,
            )
          : null,
        h(
          'div',
          { className: 'jp-note-head', onPointerDown: startDrag, onContextMenu: (e) => e.preventDefault() },
          h(
            'span',
            { className: 'jp-note-name' },
            h('span', { className: 'jp-note-caret', 'data-junimo-caret': 'panel' }, panelCollapsed ? '▸' : '▾'),
            '便签',
          ),
          h('button', { type: 'button', className: 'jp-note-x', 'aria-label': '关闭', onClick: onClose }, '×'),
        ),
        panelCollapsed ? null : h(
          'div',
          { className: 'jp-note-textwrap' },
          h('textarea', {
            className: 'jp-note-text',
            value: note.text,
            spellCheck: false,
            style: { height: (layout.text == null ? NOTE_DEFAULT.text : layout.text) + 'px' },
            placeholder: '随手记：待办、想法、今天的事…写完点「一键整理」（也能直接粘贴图片）',
            onChange: (e) => update({ text: e.target.value }),
            onPaste: onPasteImages,
          }),
          h('div', { className: 'jp-note-grip', onPointerDown: startTextResize, title: '拖动调整输入框高度' }),
        ),
        panelCollapsed || !(note.images || []).length
          ? null
          : h(
              'div',
              { className: 'jp-note-imgs' },
              (note.images || []).map((img, index) =>
                h(
                  'span',
                  { key: img.id, className: 'jp-note-img' },
                  h('img', {
                    className: 'jp-note-img-pic',
                    src: img.data,
                    alt: img.name || '图片',
                    title: img.name || '图片',
                    onClick: () => setViewer({ index, zoom: 1, x: 0, y: 0 }),
                  }),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'jp-note-img-x',
                      'aria-label': '删除图片',
                      title: '删除这张图片',
                      onClick: () => removeImage(img.id),
                    },
                    '×',
                  ),
                ),
              ),
              h('span', { className: 'jp-note-img-count' }, (note.images || []).length + '/' + imageLimit),
            ),
        imageHint
          ? h('div', { className: 'jp-note-imghint' }, imageHint)
          : null,
        panelCollapsed ? null : h(
          'div',
          { className: 'jp-note-actions' },
          h('button', { type: 'button', className: 'jp-note-btn', disabled: busy, onClick: run }, busy ? '整理中…' : '一键整理'),
        ),
        error
          ? h(
              'div',
              { className: 'jp-note-err' },
              h('span', null, error),
              needModel && typeof onPickModel === 'function'
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'jp-note-err-btn',
                      onClick: () => onPickModel(),
                    },
                    '去选模型',
                  )
                : null,
            )
          : null,
        panelCollapsed ? null : h(
          'div',
          { className: 'jp-note-body', ref: bodyRef },
          h(
            'div',
            {
              className: 'jp-note-sec jp-note-todos' + (todosCollapsed ? ' jp-note-sec-collapsed' : ''),
              ref: todosSecRef,
              style: todosCollapsed
                ? { flexBasis: 'auto' }
                : notesCollapsed
                  ? keepTodos
                  : { flexBasis: layout.split * 100 + '%' },
            },
            h(
              'div',
              { className: 'jp-note-title', onClick: () => toggleCollapsed('todos'), title: todosCollapsed ? '展开待办' : '收起待办' },
              h(
                'span',
                { className: 'jp-note-title-text' },
                h('span', { className: 'jp-note-caret' }, todosCollapsed ? '▸' : '▾'),
                '待办',
              ),
              h(
                'span',
                { className: 'jp-note-tools', onClick: (e) => e.stopPropagation() },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'jp-note-clear' + (confirming === 'todos' ? ' jp-note-clear-armed' : ''),
                    onClick: () => askClear('todos'),
                    title: '清空全部待办',
                  },
                  confirming === 'todos' ? '确认清空' : '清空',
                ),
                h(
                  'button',
                  { type: 'button', className: 'jp-note-copy', onClick: copyTodos, title: '复制待办为 Markdown（不含倒计时）' },
                  copied === 'todos' ? '已复制' : '复制',
                ),
              ),
            ),
            todosCollapsed
              ? null
              : h(
              'div',
              { className: 'jp-note-list', onContextMenu: (e) => openMenu('todos', null, e) },
              todoRows.length
                ? todoRows.map((item) =>
                    h(
                      'div',
                      {
                        key: item.id,
                        className: 'jp-note-item' + (item.done ? ' jp-note-done' : ''),
                        onContextMenu: item.id === NEW_TODO_ID ? undefined : (e) => openMenu('todo', item.id, e),
                        onMouseEnter: (e) => {
                          if (item.due) setDueTip({ text: dueText(item.due, item.allDay), x: e.clientX, y: e.clientY });
                        },
                        onMouseMove: (e) => {
                          setDueTip((tip) => (tip ? Object.assign({}, tip, { x: e.clientX, y: e.clientY }) : tip));
                        },
                        onMouseLeave: () => setDueTip(null),
                      },
                      editing && editing.kind === 'todo' && (editing.id === item.id || item.id === NEW_TODO_ID)
                        ? todoEditor()
                        : [
                            h('input', {
                              key: 'box',
                              type: 'checkbox',
                              className: 'jp-note-check',
                              checked: item.done,
                              onChange: (e) =>
                                update({
                                  todos: note.todos.map((row) => (row.id === item.id ? Object.assign({}, row, { done: e.target.checked }) : row)),
                                }),
                            }),
                            h('span', { key: 'label', className: 'jp-note-label' }, item.text),
                            item.due && !item.done
                              ? h(
                                  'span',
                                  { key: 'count', className: 'jp-note-count jp-note-pill' + (isOverdue(item.due, now) ? ' jp-note-over' : '') },
                                  countdownOf(item.due, now, item.allDay),
                                )
                              : null,
                          ],
                    ),
                  )
                : h('div', { className: 'jp-note-empty' }, '暂无'),
            ),
          ),
          h('div', { className: 'jp-note-split', onPointerDown: startSplit, title: '拖动调整两块的高度' }),
          h(
            'div',
            {
              className: 'jp-note-sec jp-note-notes' + (notesCollapsed ? ' jp-note-sec-collapsed' : ''),
              ref: notesSecRef,
              style: notesCollapsed ? { flex: '0 0 auto' } : todosCollapsed ? keepNotes : undefined,
            },
            h(
              'div',
              { className: 'jp-note-title', onClick: () => toggleCollapsed('notes'), title: notesCollapsed ? '展开记事' : '收起记事' },
              h(
                'span',
                { className: 'jp-note-title-text' },
                h('span', { className: 'jp-note-caret' }, notesCollapsed ? '▸' : '▾'),
                '记事',
              ),
              h(
                'span',
                { className: 'jp-note-tools', onClick: (e) => e.stopPropagation() },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'jp-note-clear' + (confirming === 'notes' ? ' jp-note-clear-armed' : ''),
                    onClick: () => askClear('notes'),
                    title: '清空全部记事',
                  },
                  confirming === 'notes' ? '确认清空' : '清空',
                ),
                h(
                  'button',
                  { type: 'button', className: 'jp-note-copy', onClick: copyNotes, title: '复制记事为 Markdown' },
                  copied === 'notes' ? '已复制' : '复制',
                ),
              ),
            ),
            notesCollapsed
              ? null
              : h(
              'div',
              {
                className: 'jp-note-list' + (editing && editing.kind === 'notes' ? ' jp-note-list-editing' : ''),
                onContextMenu: (e) => openMenu('notes', null, e),
              },
              editing && editing.kind === 'notes'
                ? notesEditor()
                : note.notes.length
                  ? note.notes.map((line, index) => h('div', { key: 'n' + index, className: 'jp-note-line' }, line))
                  : h('div', { className: 'jp-note-empty' }, '暂无'),
            ),
          ),
        ),
        itemMenu
          ? h(
              'div',
              {
                className: 'jp-note-menu',
                style: {
                  position: 'fixed',
                  left: Math.min(itemMenu.x, (window.innerWidth || 1200) - 96) + 'px',
                  top: Math.min(itemMenu.y, (window.innerHeight || 800) - 70) + 'px',
                },
                onPointerDown: (e) => e.stopPropagation(),
              },
              itemMenu.kind === 'todos'
                ? h('button', { type: 'button', onClick: () => startEdit('todo', null) }, '添加')
                : h('button', { type: 'button', onClick: () => startEdit(itemMenu.kind, itemMenu.id) }, '编辑'),
              /* 记事是一整块，右键「删除」等于一次清空全部内容，太容易误触；
                 只留「编辑」（在里面删行），清空走标题栏的「清空」二次确认 */
              itemMenu.kind === 'todo'
                ? h('button', { type: 'button', className: 'jp-note-danger', onClick: () => removeItem('todo', itemMenu.id) }, '删除')
                : null,
              /* 单条待办上右键也能直接加一条，不用先移出列表 */
              itemMenu.kind === 'todo'
                ? h('button', { type: 'button', onClick: () => startEdit('todo', null) }, '添加')
                : null,
            )
          : null,
        viewer && (note.images || [])[viewer.index]
          ? h(
              'div',
              {
                className: 'jp-view',
                'data-jp-view': '',
                onPointerDown: (e) => e.stopPropagation(),
                onContextMenu: (e) => e.preventDefault(),
                onClick: (e) => {
                  if (e.target === e.currentTarget) setViewer(null);
                },
              },
              h(
                'div',
                { className: 'jp-view-bar' },
                h('span', { className: 'jp-view-count' }, viewer.index + 1 + ' / ' + (note.images || []).length),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'jp-view-btn',
                    'data-jp-view-prev': '',
                    'aria-label': '上一张',
                    disabled: (note.images || []).length < 2,
                    onClick: () => stepViewer(-1),
                  },
                  '‹',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'jp-view-btn',
                    'data-jp-view-next': '',
                    'aria-label': '下一张',
                    disabled: (note.images || []).length < 2,
                    onClick: () => stepViewer(1),
                  },
                  '›',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'jp-view-btn',
                    'data-jp-view-out': '',
                    'aria-label': '缩小',
                    onClick: () => zoomViewer(1 / 1.25),
                  },
                  '−',
                ),
                h('span', { className: 'jp-view-zoom' }, Math.round(viewer.zoom * 100) + '%'),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'jp-view-btn',
                    'data-jp-view-in': '',
                    'aria-label': '放大',
                    onClick: () => zoomViewer(1.25),
                  },
                  '+',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'jp-view-btn',
                    'data-jp-view-fit': '',
                    onClick: () => setViewer((v) => (v ? Object.assign({}, v, { zoom: 1, x: 0, y: 0 }) : v)),
                  },
                  '适应',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'jp-view-btn',
                    'data-jp-view-close': '',
                    'aria-label': '关闭',
                    onClick: () => setViewer(null),
                  },
                  '×',
                ),
              ),
              h(
                'div',
                { className: 'jp-view-stage' },
                h('img', {
                  className: 'jp-view-pic',
                  ref: viewPicRef,
                  src: (note.images || [])[viewer.index].data,
                  alt: (note.images || [])[viewer.index].name || '图片',
                  draggable: false,
                  style: {
                    transform: 'translate(' + viewer.x + 'px,' + viewer.y + 'px) scale(' + viewer.zoom + ')',
                  },
                  onPointerDown: startViewPan,
                  onPointerMove: moveViewPan,
                  onPointerUp: endViewPan,
                  onPointerCancel: endViewPan,
                }),
              ),
            )
          : null,
        panelCollapsed
          ? null
          : ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((dir) =>
              h('div', { key: dir, className: 'jp-note-handle jp-note-handle-' + dir, onPointerDown: startResize(dir) }),
            ),
      );
    }

    /* ------------------------------------------------------------------ *
     * 8. Plugin entry
     * ------------------------------------------------------------------ */
    const STYLE_ID = 'dsh-junimo-pet/style';
    /* how recent a transcript write has to be before it counts as "alive" */
    const ACTIVITY_GRACE_MS = 20000;

    function apply(ctx) {
      const prefs = loadPrefs();
      const store = createStore({
        pose: 'idle',
        sprite: { name: 'hop', mirror: false, seq: 0 },
        emote: null,
        pending: 0,
        running: 0,
        dialog: null,
        /* 对话卡片：模型通过 junimo_emote 带 note 写进来的内容，和提醒卡片分开存 */
        talkCard: null,
        /* 「主动对话」开关（宿主那边注册工具用，这里只是显示状态） */
        emoteTool: false,
        /* 打开前的说明 + 二次确认 */
        emoteAskOpen: false,
        recaps: loadRecaps(prefs.keep, prefs.keepCount),
        seatId: null,
        pinnedUntil: 0,
        dismissedAt: 0,
        closedAt: 0,
        prefs,
      });
      const emoter = createEmoter(store);

      /* 动作层：wave / cheer 是一次性动作，播完自动回到待机跳 */
      let spriteSeq = 0;
      const playSprite = (name, mirror) => {
        spriteSeq += 1;
        store.set({ sprite: { name, mirror: !!mirror, seq: spriteSeq } });
      };

      /* 摘要一变就落盘：重启 DSH（比如只为更新插件）之后还在 */
      let savedRecaps = store.get().recaps;
      const unsubscribeRecaps = store.subscribe((state) => {
        if (state.recaps === savedRecaps) return;
        savedRecaps = state.recaps;
        saveRecaps(state.recaps);
      });
      if (typeof ctx.effect === 'function' && typeof unsubscribeRecaps === 'function') {
        ctx.effect(() => () => unsubscribeRecaps());
      }

      const getCopy = () => {
        let active = '';
        try {
          const locale = ctx.locale && ctx.locale.getSnapshot ? ctx.locale.getSnapshot() : null;
          active = (locale && locale.active) || '';
        } catch (error) {
          active = '';
        }
        return copyFor(active);
      };

      const Pet = createPet(store, getCopy, emoter, playSprite);

      /* Which conversation is on screen. No DSH release puts it in the session
         list; the mounted seat is the only sanctioned source (`sidebarRight.mounted`,
         an observable). Missing service -> seatId stays null and the card falls
         back to the newest recap of any session. */
      const seat = (() => {
        const read = () => {
          try {
            const service = ctx.get('sidebarRight');
            return service && service.mounted && typeof service.mounted.getSnapshot === 'function'
              ? service.mounted.getSnapshot()
              : null;
          } catch (error) {
            return null;
          }
        };
        const subscribe = (listener) => {
          try {
            const service = ctx.get('sidebarRight');
            return service && service.mounted && typeof service.mounted.subscribe === 'function'
              ? service.mounted.subscribe(listener)
              : null;
          } catch (error) {
            return null;
          }
        };
        return { read, subscribe };
      })();

      const seatAvailable = () => {
        try {
          const service = ctx.get('sidebarRight');
          return Boolean(service && service.mounted && typeof service.mounted.getSnapshot === 'function');
        } catch (error) {
          return false;
        }
      };

      const refreshSeat = () => {
        /* 没有这个服务就别动 seatId：老版本 / 测试环境里卡片退回「最新一条摘要」 */
        if (!seatAvailable()) return;
        const id = seat.read();
        const next = id == null || id === '' ? null : String(id);
        if (next !== store.get().seatId) store.set({ seatId: next });
      };
      refreshSeat();
      {
        let stop = null;
        try {
          stop = seat.subscribe(refreshSeat);
        } catch (error) {
          stop = null;
        }
        const timer = window.setInterval(refreshSeat, 700);
        if (typeof ctx.effect === 'function') {
          ctx.effect(() => () => {
            window.clearInterval(timer);
            if (typeof stop === 'function') stop();
          });
        }
      }

      /* pinning lives on the store so the background timers can pin a card as
         well: a reminder you were not around to see must still be readable */
      function pinCard(ms) {
        const now = Date.now();
        store.set({ pinnedUntil: now + (ms || 12000), dismissedAt: now, closedAt: 0 });
      }
      let lastRecapAt = 0;

      /* 发起一次 AI 播报：落状态、发请求、成功后写进摘要、顶出卡片 */
      const runRecap = (asked, title, provider, model) => {
        const askedAt = Date.now();
        lastSummaryArgs = { sessionId: asked, title, provider, model };
        store.set({ traceAskAt: askedAt, traceAskId: String(asked == null ? '' : asked), recapError: null });
        return askSummary(asked, title, provider, model).then((recap) => {
          const after = store.get();
          if (recap) store.set({ traceOkAt: Date.now(), traceAskAt: 0 });
          /* 失败或被停掉：把「等待中」收掉，原因由 onRecapError 写进状态行 */
          else if (after.traceAskAt) store.set({ traceAskAt: 0 });
          /* a newer turn wins: never show a stale recap */
          if (!recap || askedAt < lastRecapAt) return;
          lastRecapAt = askedAt;
          /* 会话名三层兜底，各管一件事：
             1) 会话列表（和提醒共用 sessionTitle，最准）
             2) 宿主侧会话对象（列表里查不到时）
             3) id 前缀（最后保底，至少不是空白） */
          let who = '';
          try {
            who = watcher && typeof watcher.titleOf === 'function' && asked != null ? String(watcher.titleOf(asked) || '') : '';
          } catch (error) {
            who = '';
          }
          if (!who && recap.title) who = String(recap.title).trim().slice(0, 24);
          if (!who) who = String(asked == null ? '' : asked).replace(/^session-/, '').slice(0, 8);
          const sessionKey = String(asked == null ? '' : asked);
          const before = store.get();
          store.set({
            recaps: pushRecap(
              before.recaps,
              sessionKey,
              { at: askedAt, title: who, line: recap.line, points: recap.points },
              before.prefs.keep,
              before.prefs.keepCount,
            ),
          });
          /* 只有「屏幕上正开着的那个会话」才把卡片顶出来；别的会话的摘要先存着，
             等你切过去再看 */
          if (!before.seatId || sameSession(before.seatId, sessionKey)) pinCard(12000);
        }).catch((error) => {
          /* 成功路径里抛出来的异常也要落到状态行：之前这里没有 catch，
             一旦抛错就变成「已等 N 秒…」永远转下去，而且只有控制台有线索 */
          const now = store.get();
          const known = now.recapError && now.recapError.at >= askedAt;
          store.set({
            traceAskAt: 0,
            recapError: known
              ? now.recapError
              : { at: Date.now(), reason: 'error', message: String((error && error.message) || error) },
          });
        });
      };
      startRecap = runRecap;
      /* 菜单里的「停止」：中止请求，状态行改成「已停止」，可以重试 */
      stopRecap = () => {
        const active = activeSummary;
        if (!active) return false;
        active.stopped = true;
        try {
          if (active.controller) active.controller.abort();
        } catch (error) {
          /* ignore */
        }
        store.set({ traceAskAt: 0, recapError: { at: Date.now(), reason: 'stopped', message: '' } });
        return true;
      };
      /* 菜单里的「重试」：用上一次的参数再发一次 */
      retryRecap = () => {
        const args = lastSummaryArgs;
        if (!args) return false;
        const prefsNow = store.get().prefs;
        if (!talkOnFor(prefsNow, args.sessionId) || !prefsNow.aiProvider || !prefsNow.aiModel) return false;
        runRecap(args.sessionId, args.title, prefsNow.aiProvider, prefsNow.aiModel);
        return true;
      };
      /* 审批的叫声要等一下再发：自动答掉的审批（< 2 秒）不该吵你 */
      let approvalChirp = 0;
      const APPROVAL_CHIRP_DELAY = 2000;

      const register = () => {
        ensureFont();

        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = CSS;
        document.head.appendChild(style);

        /* 开场挥一次手。一次运行只挥一次：刷新页面、切会话都不再重复，
           免得每次加载都像在跟人打招呼 */
        try {
          if (!window.sessionStorage.getItem('dsh-junimo-pet:greeted')) {
            window.sessionStorage.setItem('dsh-junimo-pet:greeted', '1');
            playSprite('wave');
          }
        } catch (error) {
          /* 隐私模式下 sessionStorage 会抛错，挥手照做 */
          playSprite('wave');
        }

        const watcher = createWatcher(ctx, (kind, payload) => {
          if (kind === 'approval') {
            store.set({ pose: 'alert' });
            emoter.show('alert', { sticky: true });
            if (typeof playSprite === 'function') playSprite('wave');
            /* 先等两秒：审批要是自己就答掉了，这一声就不叫了 */
            if (approvalChirp) window.clearTimeout(approvalChirp);
            approvalChirp = window.setTimeout(() => {
              approvalChirp = 0;
              if (store.get().pending > 0 && !store.get().prefs.muted) Voice.play('approval');
            }, APPROVAL_CHIRP_DELAY);
          } else if (kind === 'sync') {
            const count = payload && typeof payload.count === 'number' ? payload.count : 0;
            const busy = payload && typeof payload.running === 'number' ? payload.running : 0;
            const current = store.get();
            if (count === current.pending && busy === current.running) return;
            lastChange = Date.now();
            lastSync = lastChange;
            store.set({
              pending: count,
              running: busy,
              pose: count > 0 ? 'alert' : current.pose === 'alert' ? 'idle' : current.pose,
            });
            /* the "!" belongs to a waiting approval: it stays up until the
               approval is actually gone, whatever else the pet emotes about */
            if (count === 0 && approvalChirp) {
              window.clearTimeout(approvalChirp);
              approvalChirp = 0;
            }
            if (count === 0 && current.emote && current.emote.id === 'alert') emoter.clear();
            else if (count > 0 && (!current.emote || current.emote.id !== 'alert')) emoter.show('alert', { sticky: true });
            /* only a real change withdraws a reminder: the count or the running
               flag actually moving, not merely a sync that noticed something */
            if (count !== current.pending || busy !== current.running) clearAlertCard();
          } else if (kind === 'done') {
            /* a reply landing is progress: the reminder has done its job */
            clearAlertCard();
            store.set({ pose: 'happy' });
            if (typeof playSprite === 'function') playSprite('cheer');
            if (!store.get().prefs.muted) Voice.play('done');
            /* 回复完成：一张提醒卡片「会话名 / 回复完成了」。提醒卡片不用 AI，永远出现 */
            const doneId = payload && payload.id;
            const doneName = doneId
              ? label(() => (watcher && watcher.labelOf ? watcher.labelOf(doneId) : ''))
              : '';
            showAlertCard(doneName, getCopy().doneLine, 'done');
            /* 三个条件缺一不可：开关打开、provider 和 model 都选了。
               少任何一个都不发请求，避免"关了播报却还在烧 token" */
            const prefsNow = store.get().prefs;
            if (talkOnFor(prefsNow, payload && payload.id) && prefsNow.aiProvider && prefsNow.aiModel) {
              runRecap(payload && payload.id, payload && payload.title, prefsNow.aiProvider, prefsNow.aiModel);
            }
          }
        });

        /* commands the agent pushes through the junimo_emote tool */
        let emoteCardTimer = 0;
        let cmdSeq = 0;
        let cmdTimer = window.setInterval(() => {
          pollCommands(cmdSeq, (item) => {
            if (!item) return;
            if (item.emote) emoter.show(String(item.emote), { ttl: item.note ? 9000 : 3600 });
            if (item.sound && item.sound !== 'none' && !store.get().prefs.muted) {
              Voice.play(String(item.sound));
            }
            if (item.note) {
              const who = item.sessionId
                ? label(() => (watcher && watcher.labelOf ? watcher.labelOf(item.sessionId) : ''))
                : '';
              const at = Date.now();
              /* 对话卡片：模型要说话时才出现（插件测试、用户明确要求），
                 和提醒卡片是两种卡片，各占各的位置 */
              store.set({
                talkCard: {
                  title: getCopy().talkTitle,
                  line: String(item.note),
                  points: [],
                  at,
                  ttl: 12000,
                  kind: 'talk',
                },
              });
              window.clearTimeout(emoteCardTimer);
              emoteCardTimer = window.setTimeout(() => {
                const cur = store.get();
                if (cur.talkCard && cur.talkCard.at === at) store.set({ talkCard: null });
              }, 12000);
            }
          }).then((seq) => {
            cmdSeq = seq;
          });
        }, 2500);

        /* two things worth nagging about, and nothing else: an approval that has
           been sitting there, and a session whose transcript went quiet. */
        let pendingSince = 0;
        let lastNudge = 0;
        /* the sync event is the moment the state actually changed, not the moment
           the 15 s timer next happens to look */
        let lastSync = 0;

        /* An alert card is only ever a reminder: it replaces whatever the pet was
           saying, remembers that card, and the very next piece of real progress
           puts the old one back. If you answered in the meantime the card simply
           disappears instead of coming back. */
        let alertCard = 0;
        let alertKind = '';

        /* the session label comes from the session list, not from a model */
        function label(fn) {
          try {
            if (typeof fn !== 'function') return '';
            const value = fn();
            return typeof value === 'string' ? value : '';
          } catch (error) {
            return '';
          }
        }

        /* the reminder text is fixed: there are exactly two reasons for it,
           so there is nothing for a model to add */
        function showAlertCard(title, line, kind) {
          const current = store.get();
          alertCard = Date.now();
          alertKind = kind || '';
          /* 摘要卡片不再是「一张卡」而是按会话派生出来的，所以提醒消失后不用还原任何东西：
             提醒一撤，当前会话的摘要自己就回来了 */
          store.set({ dialog: { title: title || '', line, points: [], at: alertCard, ttl: kind === 'done' ? 9000 : 0, kind: kind || 'alert' } });
          pinCard(12000);
        }

        /* Put the screen back the way it was before the reminder. The previous
           card is whatever was there (a recap, usually); if there was none the
           card simply goes away. */
        function clearAlertCard() {
          const current = store.get();
          /* 只收提醒卡片；对话卡片有自己的 TTL，互不干扰 */
          const mine = current.dialog && current.dialog.at === alertCard;
          alertCard = 0;
          alertKind = '';
          if (!mine) return;
          store.set({ dialog: null });
        }

        /* a session that is running but has been silent long enough */
        function stalledSession(current) {
          if (!current.running) return null;
          if (!activityById.size) return null;
          /* 只认此刻还在跑的会话：已经结束的会话不该因为上一轮留下的静默时长被报卡住 */
          const live = new Set();
          runningIdsForProbe().forEach((id) => live.add(bareId(id)));
          if (!live.size) return null;
          let worst = null;
          let worstId = null;
          activityById.forEach((age, id) => {
            if (!live.has(bareId(id))) return;
            if (typeof age !== 'number' || !isFinite(age) || age < STALL_MS) return;
            if (worst === null || age > worst) {
              worst = age;
              worstId = id;
            }
          });
          return worstId ? { id: worstId, age: worst } : null;
        }

        function runningIdsForProbe() {
          try {
            const fn = watcher && watcher.runningIds;
            const ids = typeof fn === 'function' ? fn() : [];
            return Array.isArray(ids) ? ids.slice(0, 12) : [];
          } catch (error) {
            return [];
          }
        }

        function stallTick() {
          const current = store.get();
          const stuck = stalledSession(current);
          const now = Date.now();
          if (stuck) {
            if (stalledId === stuck.id) return;
            /* a second reminder for the same quiet stretch is noise */
            if (now - lastStallNudge < 60000) return;
            stalledId = stuck.id;
            lastStallNudge = now;
            emoter.show('question', { ttl: 6000 });
            if (typeof playSprite === 'function') playSprite('wave');
            const name = label(() => (watcher && watcher.labelOf ? watcher.labelOf(stuck.id) : ''));
            showAlertCard(name, '会话好像卡住了', 'stall');
            if (!current.prefs.muted) Voice.play('call');
            return;
          }
          /* the session moved again. Only a stall card is ours to withdraw:
             an approval card belongs to the other watchdog. */
          const hadStall = stalledId !== null;
          stalledId = null;
          if (hadStall && alertKind === 'stall') clearAlertCard();
        }

        /* a seam for the harness only: the test page sets window.__JUNIMO_TEST__
           before the module loads, the real app never does — so the production
           bundle exposes nothing on window */
        if (typeof window !== 'undefined' && window.__JUNIMO_TEST__ === true) {
          window.__junimoTestHooks = {
            showAlert: showAlertCard,
            clearAlert: clearAlertCard,
            peek: () => store.get(),
            put: (patch) => store.set(patch),
            putRecap: (id, entry) => {
              const now = store.get();
              store.set({ recaps: pushRecap(now.recaps, String(id), entry, now.prefs.keep, now.prefs.keepCount) });
            },
            reach: () => (reachProbe.current ? reachProbe.current() : false),
            placeCard: (pet, w, h, deco) => placeCardNear(pet, w, h, 8, null, deco),
            loadStoredRecaps: () => loadRecaps(store.get().prefs.keep, store.get().prefs.keepCount),
            obstacles: () => (roamObstaclesProbe ? roamObstaclesProbe() : []),
            roamIdle: (dir, rand) => (roamIdleProbe ? roamIdleProbe.try(dir, rand) : false),
            roamIdleReset: () => (roamIdleProbe ? roamIdleProbe.reset() : null),
            roamIdleSpec: () => (roamIdleProbe ? { gap: roamIdleProbe.gap, chance: roamIdleProbe.chance } : null),
            roamIdlePause: () => (roamIdleProbe && roamIdleProbe.pauseLeft ? roamIdleProbe.pauseLeft() : 0),
            /* 模拟一次「重启」：重新从 localStorage 读 prefs */
            reloadPrefs: () => {
              const prefs = loadPrefs();
              store.set({ prefs });
              return prefs;
            },
            cardAnchor: () =>
              cardAnchorProbe.current ? { left: cardAnchorProbe.current.left, top: cardAnchorProbe.current.top } : null,
            petSpot: (card, size, bubbleH) => placePetNearCard(card, size, bubbleH),
            askRecap: (id, title) => {
              const p = store.get().prefs;
              return typeof startRecap === 'function' ? startRecap(id, title, p.aiProvider, p.aiModel) : null;
            },
            framePixels: (name, frame) => {
              const set = ANIM_PIXELS[name];
              return set && set[frame] ? set[frame].length : -1;
            },
            animSpec: (name) => {
              const spec = ANIM_SETS[name];
              return spec ? { ms: spec.ms, loops: spec.loops || 1, frames: spec.frames.length } : null;
            },
            frameRowCounts: (name, frame) => {
              const set = ANIM_SETS[name];
              const rows = set && set.frames[frame];
              if (!rows) return null;
              return rows.map((r) => r.split('').filter((ch) => ch !== '.').length);
            },
            stopRecap: () => (typeof stopRecap === 'function' ? stopRecap() : false),
            retryRecap: () => (typeof retryRecap === 'function' ? retryRecap() : false),
          };
        }

        const nudgeTimer = window.setInterval(() => {
          const current = store.get();
          const now = Date.now();
          if (current.pending > 0) {
            /* start counting from the moment the approval actually showed up,
               not from the moment this timer first noticed it */
            if (!pendingSince) pendingSince = lastSync || now;
            if (now - pendingSince >= 90000 && now - lastNudge >= 90000) {
              lastNudge = now;
              emoter.show('alert', { sticky: true });
              const who = label(watcher && watcher.pendingLabel);
              if (typeof playSprite === 'function') playSprite('wave');
              const waitingKind = label(watcher && watcher.pendingKind);
              const waitingWhy = label(watcher && watcher.pendingReason);
              const waitingLine =
                waitingKind === 'secret'
                  ? waitingWhy
                    ? '等你输入密钥：' + waitingWhy.slice(0, 40)
                    : '等你输入密钥'
                  : '审批还在等处理';
              showAlertCard(who, waitingLine, 'approval');
              if (!current.prefs.muted) Voice.play('call');
            }
          } else {
            pendingSince = 0;
          }
          /* ask the host how long each running session has really been quiet */
          probeStaleness(runningIdsForProbe(), stallTick);
        }, 15000);

        /* every so often it just emotes at you, like a pet that lives here */
        /* The idle emote is chosen from the live state, never at random:
           busy session -> "..." (working), a long quiet stretch -> "Zz"
           (asleep), otherwise a friendly face that alternates. */
        let quietTicks = 0;
        let moodStep = 0;
        const moodTimer = window.setInterval(() => {
          const current = store.get();
          if (!current.prefs.mood || current.emote || current.pending > 0) return;
          if (current.pose !== 'idle') return;
          /* 偶尔伸个懒腰：官方 stretch 动作，比表情更像一只活着的宠物 */
          const stretchNow = moodStep % 3 === 2 && !current.prefs.roam && !current.prefs.still;
          moodStep += 1;
          if (stretchNow) {
            if (typeof playSprite === 'function') playSprite('stretch');
            return;
          }
          let id;
          if (current.running > 0) {
            quietTicks = 0;
            id = 'note';
          } else {
            quietTicks += 1;
            if (quietTicks >= 3) id = 'sleep';
            else id = moodStep % 2 === 0 ? 'happy' : 'heart';
          }
          emoter.show(id, { ttl: 3400 });
        }, 42000);

        const offSlot = ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register({ name: 'shell.overlay', id: 'junimo-pet', order: 100 }, () =>
            h(PetOverlay, null, h(Pet)),
          ),
        );

        return () => {
          window.clearInterval(moodTimer);
          window.clearInterval(cmdTimer);
          window.clearInterval(nudgeTimer);
          emoter.dispose();
          try {
            if (typeof offSlot === 'function') offSlot();
          } catch (error) {
            /* ignore */
          }
          watcher.dispose();
          const node = document.getElementById(STYLE_ID);
          if (node && node.parentNode) node.parentNode.removeChild(node);
          else if (node && typeof node.remove === 'function') node.remove();
        };
      };

      if (typeof ctx.effect === 'function') {
        ctx.effect(register);
      } else {
        register();
      }
    }

    return {
      inject: ['slots', 'sessions', 'locale'],
      apply,
    };
  },
});
