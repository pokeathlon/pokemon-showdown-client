/**
 * Pokemon Showdown Tooltips
 *
 * A file for generating tooltips for battles. This should be IE7+ and
 * use the DOM directly.
 *
 * @author Guangcong Luo <guangcongluo@gmail.com>
 * @license MIT
 */

import { Pokemon, type Battle, type PPState, type ServerPokemon } from "./battle";
import { Dex, type ModdedDex, TL, toID, type ID } from "./battle-dex";
import type { BattleScene } from "./battle-animations";
import { BattleLog } from "./battle-log";
import { Move, BattleNatures } from "./battle-dex-data";
import { BattleTextParser } from "./battle-text-parser";

export class ModifiableValue {
	value = 0;
	maxValue = 0;
	comment: string[];
	battle: Battle;
	pokemon: Pokemon;
	serverPokemon: ServerPokemon;
	itemName: string;
	abilityName: string;
	abilityNames: string[];
	weatherName: string;
	isAccuracy = false;
	rejuvTerrains: boolean;
	fieldIndicator = '';
	constructor(battle: Battle, pokemon: Pokemon, serverPokemon: ServerPokemon) {
		this.comment = [];
		this.battle = battle;
		this.pokemon = pokemon;
		this.serverPokemon = serverPokemon;
		this.rejuvTerrains = battle.dex.modid === 'gen9rejuvenation' || !!battle.rules['Rejuv Terrains'];

		this.itemName = this.battle.dex.items.get(serverPokemon.item).name;
		const ability = serverPokemon.ability || pokemon?.ability || serverPokemon.baseAbility;
		this.abilityName = this.battle.dex.abilities.get(ability).name;
		this.abilityNames = [this.abilityName];
		const isDoubleAbilityMod = battle.rules['Double Ability Mod'];
		if (isDoubleAbilityMod || (battle.dex.modid === 'gen9rejuvenation' && serverPokemon.innates)) {
			const activeInnates =
				(pokemon?.innates || [])
					.concat((serverPokemon as any)?.innates || []);
			for (const innate of activeInnates) {
				if (!(innate in this.abilityNames)) {
					this.abilityNames.push(this.battle.dex.abilities.get(innate).name);
				}
			}
		}
		this.weatherName = this.battle.dex.moves.get(battle.weather).exists ?
			this.battle.dex.moves.get(battle.weather).name : this.battle.dex.abilities.get(battle.weather).name;
		if (battle.dex.modid === 'gen9rejuvenation' && pokemon) {
			if (pokemon.getSpecies(serverPokemon).id === 'sunflora' && this.tryItem('Sunflora Crest')) this.weatherName = 'Sunny Day';
			else if (pokemon.side.active.some(ally => ally?.getSpecies().id === 'raikou' && !ally.fainted &&
				(ally === pokemon ? this.tryItem('Raikou Crest') : ally.item === 'Raikou Crest' &&
				!battle.hasPseudoWeather('Magic Room') && !ally.volatiles['embargo'] && ally.effectiveAbility() !== 'Klutz'))) this.weatherName = 'Rain Dance';
		}
	}
	reset(value = 0, isAccuracy?: boolean) {
		this.value = value;
		this.fieldIndicator = '';
		this.maxValue = 0;
		this.isAccuracy = !!isAccuracy;
		this.comment = [];
	}
	tryItem(itemName: string) {
		if (itemName !== this.itemName) return false;
		if (this.battle.hasPseudoWeather('Magic Room')) {
			this.comment.push(` (${itemName} suppressed by Magic Room)`);
			return false;
		}
		if (this.pokemon?.volatiles['embargo']) {
			this.comment.push(` (${itemName} suppressed by Embargo)`);
			return false;
		}
		const ignoreKlutz = [
			"Macho Brace", "Power Anklet", "Power Band", "Power Belt", "Power Bracer", "Power Lens", "Power Weight",
		];
		if (this.tryAbility('Klutz') && !ignoreKlutz.includes(itemName)) {
			this.comment.push(` (${itemName} suppressed by Klutz)`);
			return false;
		}
		return true;
	}
	tryAbility(abilityName: string) {
		if (abilityName !== this.abilityName && !(this.battle.dex.modid === 'gen9rejuvenation' && this.abilityNames.includes(abilityName))) return false;
		if (this.pokemon?.volatiles['gastroacid']) {
			this.comment.push(` (${abilityName} suppressed by Gastro Acid)`);
			return false;
		}
		// Check for Neutralizing Gas
		if (!this.pokemon?.effectiveAbility(this.serverPokemon)) return false;
		return true;
	}
	tryWeather(weatherName?: string) {
		if (!this.weatherName) return false;
		if (!weatherName) weatherName = this.weatherName;
		else if (weatherName !== this.weatherName) return false;
		for (const side of this.battle.sides) {
			for (const active of side.active) {
				if (active && ['Air Lock', 'Cloud Nine'].includes(active.ability)) {
					this.comment.push(` (${weatherName} suppressed by ${active.ability})`);
					return false;
				}
			}
		}
		return true;
	}
	itemModify(factor: number, itemName?: string) {
		if (!itemName) itemName = this.itemName;
		if (!itemName) return false;
		if (!this.tryItem(itemName)) return false;
		return this.modify(factor, itemName);
	}
	abilityModify(factor: number, abilityName: string) {
		if (!this.tryAbility(abilityName)) return false;
		return this.modify(factor, abilityName);
	}
	weatherModify(factor: number, weatherName?: string, name?: string) {
		if (!weatherName) weatherName = this.weatherName;
		if (!weatherName) return false;
		if (!this.tryWeather(weatherName)) return false;
		return this.modify(factor, name || weatherName);
	}
	modify(factor: number, name?: string) {
		if (factor === 0) {
			if (name) this.comment.push(` (${name})`);
			this.value = 0;
			this.maxValue = 0;
			return true;
		}
		if (name) this.comment.push(` (${this.round(factor)}&times; from ${name})`);
		this.value *= factor;
		if (!(name === 'Technician' && this.maxValue > 60)) this.maxValue *= factor;
		if (this.battle.tier.includes('Super Staff Bros') &&
			!(name === 'Confirmed Town' && this.maxValue > 60)) this.maxValue *= factor;
		return true;
	}
	set(value: number, reason?: string) {
		if (reason) this.comment.push(` (${reason})`);
		this.value = value;
		this.maxValue = 0;
		return true;
	}
	setRange(value: number, maxValue: number, reason?: string) {
		if (reason) this.comment.push(` (${reason})`);
		this.value = value;
		this.maxValue = maxValue;
		return true;
	}
	round(value: number) {
		return value ? Number(value.toFixed(2)) : 0;
	}
	toString() {
		let valueString;
		if (this.isAccuracy) {
			valueString = this.value ? `${this.round(this.value)}%` : `can't miss`;
		} else {
			valueString = this.value ? `${this.round(this.value)}` : ``;
		}
		if (this.maxValue) {
			valueString += ` to ${this.round(this.maxValue)}` + (this.isAccuracy ? '%' : '');
		}
		return valueString + this.comment.join('');
	}
}

export class BattleTooltips {
	battle: Battle;

	constructor(battle: Battle) {
		this.battle = battle;
	}

	// tooltips
	// Touch delay, pressing finger more than that time will cause the tooltip to open.
	// Shorter time will cause the button to click
	static LONG_TAP_DELAY = 500; // ms
	static LONG_CLICK_DELAY = 700; // ms
	static longTapTimeout: ReturnType<typeof setTimeout> | null = null;
	static elem: HTMLDivElement | null = null;
	static parentElem: HTMLElement | null = null;
	static isLocked = false;
	static isPressed = false;
	static outsideClickListenerAdded = false;
	static allowsTouchScroll(elem: HTMLElement | null) {
		return elem && (elem.tagName === 'DIV' || elem.tagName === 'SPAN');
	}

	static hideTooltip() {
		BattleTooltips.cancelLongTap();
		if (!BattleTooltips.elem) return;
		BattleTooltips.elem.parentNode!.removeChild(BattleTooltips.elem);
		BattleTooltips.elem = null;
		BattleTooltips.parentElem = null;
		BattleTooltips.isLocked = false;
		$('#tooltipwrapper').removeClass('tooltip-locked tooltip-locking-click tooltip-locking-tap');
	}

	static cancelLongTap() {
		if (BattleTooltips.longTapTimeout) {
			clearTimeout(BattleTooltips.longTapTimeout);
			BattleTooltips.longTapTimeout = null;
		}
		$('#tooltipwrapper').removeClass('tooltip-locking-click tooltip-locking-tap');
	}

	static dismissOnOutsideClick(e: MouseEvent) {
		if (!BattleTooltips.elem) return;
		const target = e.target;
		if (target && BattleTooltips.elem.contains(target as Node)) return;
		if (target && (target as Element).closest?.('.has-tooltip')) return;
		BattleTooltips.hideTooltip();
	}

	lockTooltip() {
		if (BattleTooltips.elem && !BattleTooltips.isLocked) {
			BattleTooltips.isLocked = true;
			if (BattleTooltips.isPressed) {
				$(BattleTooltips.parentElem!).removeClass('pressed');
				BattleTooltips.isPressed = false;
			}
			// $('#tooltipwrapper').removeClass('tooltip-locking');
			$('#tooltipwrapper').addClass('tooltip-locked');
		}
	}

	handleTouchEnd(e: TouchEvent) {
		BattleTooltips.cancelLongTap();

		if (!BattleTooltips.isLocked) BattleTooltips.hideTooltip();
	}

	listen(elem: HTMLElement | JQuery) {
		if (!BattleTooltips.outsideClickListenerAdded) {
			window.addEventListener('click', BattleTooltips.dismissOnOutsideClick, true);
			BattleTooltips.outsideClickListenerAdded = true;
		}
		const $elem = $(elem);
		$elem.on('mouseover.battleTooltips', '.has-tooltip', this.mouseOverEvent);
		$elem.on('click.battleTooltips', '.has-tooltip', this.clickTooltipEvent);
		$elem.on('focus.battleTooltips', '.has-tooltip', this.showTooltipEvent);
		$elem.on('mouseout.battleTooltips', '.has-tooltip', BattleTooltips.unshowTooltip);
		const pressEvent = window.PointerEvent ? 'pointerdown' : 'mousedown';
		$elem.on(`${pressEvent}.battleTooltips`, '.has-tooltip', this.holdLockTooltipEvent);
		$elem.on('blur.battleTooltips', '.has-tooltip', BattleTooltips.unshowTooltip);
		$elem.on('mouseup.battleTooltips', '.has-tooltip', BattleTooltips.unshowTooltip);

		$elem.on('touchstart.battleTooltips', '.has-tooltip', e => {
			if (!BattleTooltips.allowsTouchScroll(e.currentTarget)) e.preventDefault();
			this.holdLockTooltipEvent(e);
			if (!BattleTooltips.parentElem) {
				// should never happen, but in case there's a bug in the tooltip handler
				BattleTooltips.parentElem = e.currentTarget;
			}
			$(BattleTooltips.parentElem!).addClass('pressed');
			BattleTooltips.isPressed = true;
		});
		$elem.on('touchend.battleTooltips', '.has-tooltip', e => {
			const allowScroll = BattleTooltips.allowsTouchScroll(e.currentTarget);
			if (!allowScroll) e.preventDefault();
			if (!allowScroll && e.currentTarget === BattleTooltips.parentElem && BattleTooltips.isPressed) {
				BattleTooltips.parentElem!.click();
			}
			BattleTooltips.unshowTooltip();
		});
		$elem.on('touchleave.battleTooltips', '.has-tooltip', BattleTooltips.unshowTooltip);
		$elem.on('touchcancel.battleTooltips', '.has-tooltip', BattleTooltips.unshowTooltip);
		$elem.on('contextmenu.battleTooltips', '.has-tooltip', e => {
			const pointerType = (e.originalEvent as PointerEvent | undefined)?.pointerType;
			if (pointerType === 'touch' || pointerType === 'pen') e.preventDefault();
		});
	}

	unlisten(elem: HTMLElement | JQuery) {
		$(elem).off('.battleTooltips');
	}

	clickTooltipEvent = (e: Event) => {
		if (BattleTooltips.isLocked) {
			e.preventDefault();
			e.stopImmediatePropagation();
		}
	};
	/**
	 * An event that will lock a tooltip if held down
	 *
	 * (Namely, a long-tap or long-click)
	 */
	holdLockTooltipEvent = (e: JQuery.TriggeredEvent) => {
		// Safari iOS simulates a mouse click (mousedown) after a touchend
		// we need to ignore it so we don't hide the locked tooltip when this happens
		if (e.type === 'pointerdown' && (e.originalEvent as PointerEvent).pointerType === 'touch') return;
		if (BattleTooltips.isLocked) BattleTooltips.hideTooltip();
		const target = e.currentTarget as HTMLElement;
		this.showTooltip(target);
		const isClick = (e.type !== 'touchstart' && target.tagName === 'BUTTON');

		BattleTooltips.longTapTimeout = setTimeout(() => {
			BattleTooltips.longTapTimeout = null;
			this.lockTooltip();
		}, isClick ? BattleTooltips.LONG_CLICK_DELAY : BattleTooltips.LONG_TAP_DELAY);
		if (isClick) {
			$('#tooltipwrapper').addClass('tooltip-locking-click');
		} else {
			$('#tooltipwrapper').addClass('tooltip-locking-tap');
		}
	};

	showTooltipEvent = (e: Event) => {
		if (BattleTooltips.isLocked) return;
		this.showTooltip(e.currentTarget as HTMLElement);
	};

	mouseOverEvent = (e: Event) => {
		// 2026-07-06 Firefox bug: can trigger mouseover after tapping a completely different button
		if (BattleTooltips.isLocked || (e as any).originalEvent?.mozInputSource === 5) return;
		this.showTooltip(e.currentTarget as HTMLElement);
	};

	/**
	 * Only hides tooltips if they're not locked
	 */
	static unshowTooltip() {
		if (BattleTooltips.isLocked) return;
		if (BattleTooltips.isPressed) {
			$(BattleTooltips.parentElem!).removeClass('pressed');
			BattleTooltips.isPressed = false;
		}
		BattleTooltips.hideTooltip();
	}

	showTooltip(elem: HTMLElement) {
		const args = (elem.dataset.tooltip || '').split('|');
		const [type] = args;
		/**
		 * If false, we instead attach the tooltip above the parent element.
		 * This is important for the move/switch menus so the tooltip doesn't
		 * cover up buttons above the hovered button.
		 */
		let ownHeight = !!elem.dataset.ownheight;

		let buf: string;
		switch (type) {
		case 'move':
		case 'zmove':
		case 'maxmove': { // move|MOVE|ACTIVEPOKEMON|[GMAXMOVE]
			let move = this.battle.dex.moves.get(args[1]);
			let teamIndex = parseInt(args[2], 10);
			let pokemon = this.battle.nearSide.active[
				teamIndex + this.battle.pokemonControlled * Math.floor(this.battle.mySide.n / 2)
			];
			let gmaxMove = args[3] ? this.battle.dex.moves.get(args[3]) : undefined;
			if (!pokemon) return false;
			let serverPokemon = this.battle.myPokemon![teamIndex];
			buf = this.showMoveTooltip(move, type, pokemon, serverPokemon, gmaxMove);
			break;
		}

		case 'pokemon': { // pokemon|SIDE|POKEMON
			// mouse over sidebar pokemon
			// pokemon definitely exists, serverPokemon always ignored
			let sideIndex = parseInt(args[1], 10);
			let side = this.battle.sides[sideIndex];
			let pokemon = side.pokemon[parseInt(args[2], 10)];
			if (args[3] === 'illusion') {
				buf = '';
				const species = pokemon.getBaseSpecies().baseSpecies;
				let index = 1;
				for (const otherPokemon of side.pokemon) {
					if (otherPokemon.getBaseSpecies().baseSpecies === species) {
						buf += this.showPokemonTooltip(otherPokemon, null, false, index);
						index++;
					}
				}
			} else {
				buf = this.showPokemonTooltip(pokemon);
			}
			break;
		}
		case 'activepokemon': { // activepokemon|SIDE|ACTIVE
			// mouse over active pokemon
			// pokemon definitely exists, serverPokemon maybe
			let sideIndex = parseInt(args[1], 10);
			let side = this.battle.sides[+this.battle.viewpointSwitched ^ sideIndex];
			let activeIndex = parseInt(args[2], 10);
			let pokemonIndex = activeIndex;
			if (activeIndex >= 1 && this.battle.sides.length > 2) {
				pokemonIndex -= 1;
				side = this.battle.sides[side.n + 2];
			}
			let pokemon = side.active[activeIndex];
			let serverPokemon = null;
			if (side === this.battle.mySide && this.battle.myPokemon) {
				serverPokemon = this.battle.myPokemon[pokemonIndex];
			}
			if (side === this.battle.mySide.ally && this.battle.myAllyPokemon) {
				serverPokemon = this.battle.myAllyPokemon[pokemonIndex];
			}
			if (!pokemon) return false;
			buf = this.showPokemonTooltip(pokemon, serverPokemon, true);
			break;
		}
		case 'switchpokemon': { // switchpokemon|POKEMON
			// mouse over switchable pokemon
			// serverPokemon definitely exists, sidePokemon maybe
			// let side = this.battle.mySide;
			let activeIndex = parseInt(args[1], 10);
			let pokemon = null;
			/* if (activeIndex < side.active.length && activeIndex < this.battle.pokemonControlled) {
				pokemon = side.active[activeIndex];
				if (pokemon && pokemon.side === side.ally) pokemon = null;
			} */
			let serverPokemon = this.battle.myPokemon![activeIndex];
			buf = this.showPokemonTooltip(pokemon, serverPokemon);
			break;
		}
		case 'allypokemon': { // allypokemon|POKEMON
			// mouse over ally's pokemon in multi battles
			// serverPokemon definitely exists, sidePokemon maybe
			// let side = this.battle.mySide.ally;
			let activeIndex = parseInt(args[1], 10);
			let pokemon = null;
			/* if (activeIndex < side.pokemon.length) {
				pokemon = side.pokemon[activeIndex] || side.ally ? side.ally.pokemon[activeIndex] : null;
			} */
			let serverPokemon = this.battle.myAllyPokemon ? this.battle.myAllyPokemon[activeIndex] : null;
			buf = this.showPokemonTooltip(pokemon, serverPokemon);
			break;
		}
		case 'field': {
			buf = this.showFieldTooltip();
			break;
		}
		default:
			// "throws" an error without crashing
			Promise.resolve(new Error(`unrecognized type`));
			buf = `<p class="message-error" style="white-space: pre-wrap">${new Error(`unrecognized type`).stack!}</p>`;
		}

		this.placeTooltip(buf, elem, ownHeight, type);
		return true;
	}

	placeTooltip(innerHTML: string, hoveredElem?: HTMLElement, notRelativeToParent?: boolean, type?: string) {
		let $elem;
		if (hoveredElem) {
			$elem = $(hoveredElem);
		} else {
			$elem = (this.battle.scene as BattleScene).$turn;
			notRelativeToParent = true;
		}

		let hoveredX1 = $elem.offset()!.left;

		if (!notRelativeToParent) {
			$elem = $elem.parent();
		}

		let hoveredY1 = $elem.offset()!.top;
		let hoveredY2 = hoveredY1 + $elem.outerHeight()!;

		// (x, y) are the left and top offsets of #tooltipwrapper, which mark the
		// BOTTOM LEFT CORNER of the tooltip

		let x = Math.max(hoveredX1 - 2, 0);
		let y = Math.max(hoveredY1 - 5, 0);

		let $wrapper = $('#tooltipwrapper');
		if (!$wrapper.length) {
			$wrapper = $(`<div id="tooltipwrapper" role="tooltip"></div>`);
			$(document.body).append($wrapper);
			$wrapper.on('click', e => {
				try {
					const selection = window.getSelection()!;
					if (selection.type === 'Range') return;
				} catch {}
				BattleTooltips.hideTooltip();
			});
		} else {
			$wrapper.removeClass('tooltip-locked');
		}
		$wrapper.css({
			left: Math.min(x, document.documentElement.clientWidth - 400),
			top: y,
		});
		innerHTML = `<div class="tooltipinner"><div class="tooltip tooltip-${type!}">${innerHTML}</div></div>`;
		$wrapper.html(innerHTML).appendTo(document.body);
		BattleTooltips.elem = $wrapper.find('.tooltip')[0] as HTMLDivElement;
		BattleTooltips.isLocked = false;

		let height = $(BattleTooltips.elem).outerHeight()!;
		if (y - height < 1) {
			// tooltip is too tall to fit above the element:
			// try to fit it below it instead
			y = hoveredY2 + height + 5;
			if (y > document.documentElement.clientHeight) {
				// tooltip is also too tall to fit below the element:
				// just place it at the top of the screen
				y = height + 1;
			}
			$wrapper.css('top', y);
		} else if (y < 75) {
			// tooltip is pretty high up, put it below the element if it fits
			y = hoveredY2 + height + 5;
			if (y < document.documentElement.clientHeight) {
				// it fits
				$wrapper.css('top', y);
			}
		}

		let width = $(BattleTooltips.elem).outerWidth()!;
		const availableWidth = document.documentElement.clientWidth + window.scrollX;
		if (x > availableWidth - width - 2) {
			x = availableWidth - width - 2;
			$wrapper.css('left', x);
		} else if (x > document.documentElement.clientWidth - 400) {
			$wrapper.css('left', x);
		}

		BattleTooltips.parentElem = hoveredElem || null;
		return true;
	}

	hideTooltip() {
		BattleTooltips.hideTooltip();
	}

	static zMoveEffects: { [zEffect: string]: string } = {
		'clearnegativeboost': 'zEffectClearNegativeBoost',
		'crit2': 'zEffectCrit2',
		'heal': 'zEffectHeal',
		'curse': 'zEffectCurse',
		'redirect': 'zEffectRedirect',
		'healreplacement': 'zEffectHealReplacement',
	};

	getStatusZMoveEffect(move: Dex.Move) {
		if (move.zMove!.effect! in BattleTooltips.zMoveEffects) {
			return BattleTextParser.ui(BattleTooltips.zMoveEffects[move.zMove!.effect!]);
		}
		let boostText = '';
		let boosts = move.zMove!.boost;
		if (move.id === 'conversion' && (this.battle.dex.modid === 'gen9rejuvenation' || this.battle.rules['Rejuv Terrains']) &&
			(this.battle.hasPseudoWeather('Back Alley Field') || this.battle.hasPseudoWeather('City Field'))) {
			boosts = { atk: 2, def: 2, spa: 2, spd: 2, spe: 2 };
		}
		if (boosts) {
			boostText = Object.entries(boosts).map(([stat, boost]) =>
				`${TL.stat[stat] || stat} +${boost}`
			).join(', ');
		}
		return boostText;
	}

	static fieldMoves: { [field: string]: [naturePower: string, terrainPulse: Dex.TypeName] } = {
		'Electric Terrain': ['Thunderbolt', 'Electric'],
		'Grassy Terrain': ['Energy Ball', 'Grass'],
		'Misty Terrain': ['Mist Ball', 'Fairy'],
		'Psychic Terrain': ['Psychic', 'Psychic'],
		'Volcanic Field': ['Flamethrower', 'Fire'],
		'Corrosive Mist Field': ['Corrosive Gas', 'Poison'],
		'Icy Field': ['Ice Beam', 'Ice'],
		'Water Surface Field': ['Whirlpool', 'Water'],
		'Underwater Field': ['Water Pulse', 'Water'],
		'Murkwater Surface Field': ['Sludge Wave', 'Poison'],
		'Dragons Den Field': ['Dragon Pulse', 'Dragon'],
		'Frozen Dimensional Field': ['Ice Beam', 'Ice'],
		'Sky Field': ['Sky Attack', 'Flying'],
		'Infernal Field': ['Punishment', 'Fire'],
		'Crystal Cavern Field': ['Power Gem', '???'],
		'Dark Crystal Cavern Field': ['Dark Pulse', 'Dark'],
		'Rainbow Terrain': ['Aurora Beam', 'Dragon'],
		'Rainbow Field': ['Aurora Beam', 'Dragon'],
		'Blessed Field': ['Judgment', 'Normal'],
		'Fairy Tale Field': ['Secret Sword', 'Fairy'],
		'Starlight Arena Field': ['Moonblast', 'Dark'],
		'New World Field': ['Spacial Rend', '???'],
		'Inverse Field': ['Trick Room', 'Normal'],
		'Dimensional Field': ['Dark Pulse', 'Dark'],
		'Haunted Field': ['Phantom Force', 'Ghost'],
		'Bewitched Woods Field': ['Dazzling Gleam', 'Fairy'],
		'Chess Board Field': ['Ancient Power', 'Psychic'],
		'Big Top Arena Field': ['Acrobatics', 'Fighting'],
		'Factory Field': ['Gear Grind', 'Steel'],
		'Short-Circuit Field': ['Discharge', 'Electric'],
		'Glitch Field': ['Metronome', '???'],
		'Mirror Arena Field': ['Mirror Shot', 'Steel'],
		'Flower Garden Field': ['Growth', 'Grass'],
		'Corrupted Cave Field': ['Gunk Shot', 'Poison'],
		'Colosseum Field': ['Beat Up', 'Steel'],
		'Concert Venue Field': ['Hyper Voice', 'Normal'],
		'Back Alley Field': ['Beat Up', 'Steel'],
		'City Field': ['Smog', 'Normal'],
		'Swamp Field': ['Muddy Water', 'Water'],
		'Corrosive Field': ['Acid Spray', 'Poison'],
		'Desert Field': ['Sand Tomb', 'Ground'],
		'Rocky Field': ['Rock Smash', 'Rock'],
		'Forest Field': ['Wood Hammer', 'Bug'],
		'Wasteland Field': ['Gunk Shot', 'Poison'],
		'Beach Field': ['Meditate', 'Ground'],
		'Cave Field': ['Rock Tomb', 'Rock'],
		'Mountain Field': ['Rock Slide', 'Rock'],
		'Snowy Mountain Field': ['Avalanche', 'Ice'],
		'Deep Earth Field': ['Gravity', 'Ground'],
		'Volcanic Top Field': ['Eruption', 'Fire'],
		'Deux Finalis Field': ['Smelling Salts', 'Normal'],
	};

	static zMoveTable: { [type in Dex.TypeName]: string } = {
		Poison: "Acid Downpour",
		Fighting: "All-Out Pummeling",
		Dark: "Black Hole Eclipse",
		Grass: "Bloom Doom",
		Normal: "Breakneck Blitz",
		Rock: "Continental Crush",
		Steel: "Corkscrew Crash",
		Dragon: "Devastating Drake",
		Electric: "Gigavolt Havoc",
		Water: "Hydro Vortex",
		Fire: "Inferno Overdrive",
		Ghost: "Never-Ending Nightmare",
		Bug: "Savage Spin-Out",
		Psychic: "Shattered Psyche",
		Ice: "Subzero Slammer",
		Flying: "Supersonic Skystrike",
		Ground: "Tectonic Rage",
		Fairy: "Twinkle Tackle",
		Stellar: "",
		"???": "",
		Crystal: "",
		Nuclear: "",
		Cosmic: "",
		Light: "",
		Sound: "",
	};

	static maxMoveTable: { [type in Dex.TypeName]: string } = {
		Poison: "Max Ooze",
		Fighting: "Max Knuckle",
		Dark: "Max Darkness",
		Grass: "Max Overgrowth",
		Normal: "Max Strike",
		Rock: "Max Rockfall",
		Steel: "Max Steelspike",
		Dragon: "Max Wyrmwind",
		Electric: "Max Lightning",
		Water: "Max Geyser",
		Fire: "Max Flare",
		Ghost: "Max Phantasm",
		Bug: "Max Flutterby",
		Psychic: "Max Mindstorm",
		Ice: "Max Hailstorm",
		Flying: "Max Airstream",
		Ground: "Max Quake",
		Fairy: "Max Starfall",
		Stellar: "",
		"???": "",
		Crystal: "",
		Nuclear: "",
		Cosmic: "",
		Light: "",
		Sound: "",
	};

	getMaxMoveFromType(type: Dex.TypeName, gmaxMove?: string | Dex.Move) {
		if (gmaxMove) {
			if (typeof gmaxMove === 'string') gmaxMove = this.battle.dex.moves.get(gmaxMove);
			if (type === gmaxMove.type) return gmaxMove;
		}
		return this.battle.dex.moves.get(BattleTooltips.maxMoveTable[type]);
	}

	getDisplayedTarget(move: Dex.Move): string | null {
		switch (move.target) {
		case 'self': case 'foeSide': case 'allySide': case 'allyTeam': case 'all': case 'allies':
			// redundant with move description
			return null;
		}
		switch (this.battle.gameType) {
		case 'doubles': case 'multi':
			switch (move.target) {
			case 'normal': case 'any': return 'normalDoubles';
			case 'adjacentFoe': return 'normalFFA';
			case 'adjacentAlly': return 'adjacentAllyDoubles';
			case 'adjacentAllyOrSelf': return 'adjacentAllyOrSelfDoubles';
			case 'allAdjacentFoes': return 'allAdjacentFoesDoubles';
			case 'allAdjacent': return 'allAdjacentDoubles';
			case 'randomNormal': return 'randomNormalDoubles';
			default: return move.target;
			}
		case 'triples':
			return move.target;
		case 'freeforall':
			switch (move.target) {
			case 'normal': case 'any': case 'adjacentFoe': case 'adjacentAlly': return 'normalFFA';
			case 'adjacentAllyOrSelf': return 'self';
			case 'allAdjacent': case 'allAdjacentFoes': return 'allAdjacentFFA';
			case 'randomNormal': return 'randomNormalDoubles';
			default: return move.target;
			}
		default: // singles, rotation
			switch (move.target) {
			case 'normal': case 'any': case 'adjacentFoe': case 'scripted': case 'randomNormal':
			case 'allAdjacent': case 'allAdjacentFoes':
				// hits foe
				return null;
			case 'adjacentAllyOrSelf': return 'self';
			case 'adjacentAlly': return 'adjacentAllySingles';
			default: return move.target;
			}
		}
	}

	showMoveTooltip(
		move: Dex.Move, isZOrMax: string, pokemon: Pokemon, serverPokemon: ServerPokemon, gmaxMove?: Dex.Move
	) {
		let text = '';

		let zEffect = '';
		let foeActive = [...pokemon.side.foe.active].reverse();
		if (this.battle.gameType === 'freeforall') {
			foeActive = [...foeActive, ...pokemon.side.active].filter(active => active !== pokemon);
		}
		// TODO: move this somewhere it makes more sense
		if (pokemon.ability === '(suppressed)') serverPokemon.ability = '(suppressed)';
		let ability = toID(serverPokemon.ability || pokemon.ability || serverPokemon.baseAbility);
		let item = this.battle.dex.items.get(serverPokemon.item);

		let value = new ModifiableValue(this.battle, pokemon, serverPokemon);
		let [moveType, category] = this.getMoveType(move, value, gmaxMove || isZOrMax === 'maxmove');
		let categoryDiff = move.category !== category;

		if (isZOrMax === 'zmove') {
			if (item.zMoveFrom === move.name) {
				move = this.battle.dex.moves.get(item.zMove as string);
			} else if (move.category === 'Status') {
				move = new Move(move.id, "", {
					...move,
					name: 'Z-' + move.name,
				});
				zEffect = this.getStatusZMoveEffect(move);
			} else {
				let moveName = BattleTooltips.zMoveTable[item.zMoveType as Dex.TypeName];
				let zMove = this.battle.dex.moves.get(moveName);
				let movePower = move.zMove!.basePower;
				// the different Hidden Power types don't have a Z power set, fall back on base move
				if (!movePower && move.id.startsWith('hiddenpower')) {
					movePower = this.battle.dex.moves.get('hiddenpower').zMove!.basePower;
				}
				if (move.id === 'weatherball') {
					switch (this.battle.weather) {
					case 'sunnyday':
					case 'desolateland':
						zMove = this.battle.dex.moves.get(BattleTooltips.zMoveTable['Fire']);
						break;
					case 'raindance':
					case 'primordialsea':
						zMove = this.battle.dex.moves.get(BattleTooltips.zMoveTable['Water']);
						break;
					case 'sandstorm':
						zMove = this.battle.dex.moves.get(BattleTooltips.zMoveTable['Rock']);
						break;
					case 'hail':
					case 'snowscape':
						zMove = this.battle.dex.moves.get(BattleTooltips.zMoveTable['Ice']);
						break;
					case 'newmoon':
						zMove = this.battle.dex.moves.get(BattleTooltips.zMoveTable['Dark']);
						break;
					case 'thunderstorm':
						zMove = this.battle.dex.moves.get(BattleTooltips.zMoveTable['Electric']);
						break;
					}
				}
				if (move.id === 'mirrorbeam') moveType = zMove.type;
				move = new Move(zMove.id, zMove.name, {
					...zMove,
					category: move.category,
					basePower: movePower,
				});
				categoryDiff = false;
			}
			if (value.rejuvTerrains && move.category !== 'Status') {
				[moveType, category] = this.getMoveType(move, value);
				categoryDiff = move.category !== category;
			}
		} else if (isZOrMax === 'maxmove') {
			if (move.category === 'Status') {
				move = this.battle.dex.moves.get('Max Guard');
			} else {
				let maxMove = this.getMaxMoveFromType(moveType, gmaxMove);
				const basePower = ['gmaxdrumsolo', 'gmaxfireball', 'gmaxhydrosnipe'].includes(maxMove.id) ?
					maxMove.basePower : move.maxMove.basePower;
				move = new Move(maxMove.id, maxMove.name, {
					...maxMove,
					category: move.category,
					basePower,
				});
				categoryDiff = false;
			}
		}

		if (categoryDiff) {
			move = new Move(move.id, move.name, {
				...move,
				category,
			});
		}

		let moveName = TL(move);
		if (move.name.startsWith('Z-') && !moveName.startsWith('Z-')) moveName = `Z-${moveName}`;
		text += `<h2>${moveName}<br />`;

		text += Dex.getTypeIcon(moveType);
		if (move.id === 'terrainpulse' && moveType === '???' && this.battle.hasPseudoWeather('New World Field')) {
			text += ' ' + TL`(random type)`;
		}
		const variableCategory = ['unleashedpower', 'blindingspeed'].includes(move.id) || (value.rejuvTerrains && (
			['shellsidearm', 'superumdmove'].includes(move.id) || (this.battle.hasPseudoWeather('Deux Finalis Field') &&
			['judgment', 'multipulse', 'multiattack', 'technoblast'].includes(move.id))));
		if (variableCategory) {
			text += ` ${Dex.getCategoryIcon('Physical')} / ${Dex.getCategoryIcon('Special')}</h2>`;
		} else {
			text += ` ${Dex.getCategoryIcon(category)}</h2>`;
		}

		let powerMove = move;
		let powerType = moveType;
		if (move.id === 'naturepower') {
			let name = 'Swift';
			if (this.battle.gen > 5 || (value.rejuvTerrains && this.battle.pseudoWeather.some(([name]) => BattleTooltips.fieldMoves[name]))) {
				const terrain = this.battle.pseudoWeather.find(([name]) => name.endsWith(' Terrain'))?.[0] || '';
				const field = value.rejuvTerrains ? this.battle.pseudoWeather.find(([name]) => name.endsWith(' Field'))?.[0] || terrain : terrain;
				name = BattleTooltips.fieldMoves[field]?.[0] || 'Tri Attack';
				if (!value.rejuvTerrains && item.id === 'fieldcleats') name = 'Tri Attack';
				else if (!value.rejuvTerrains && field === 'Misty Terrain') name = 'Moonblast';
				else if (field === 'Flower Garden Field' && Number(this.battle.fieldState.growth) === 5) name = 'Petal Blizzard';
			} else if (this.battle.gen > 3) {
				name = 'Earthquake';
			}
			const called = this.battle.dex.moves.get(name);
			const [calledType, calledCategory] = this.getMoveType(called, value);
			const calledMove = `${Dex.getTypeIcon(calledType)} ${TL(called)}`;
			text += `<p>${TL`Calls ${calledMove}`}</p>`;
			if (value.rejuvTerrains) {
				powerMove = calledCategory === called.category ? called : { ...called, category: calledCategory };
				powerType = calledType;
			}
		}

		// Check if there are more than one active Pokémon to check for multiple possible BPs.
		let showingMultipleBasePowers = false;
		if (powerMove.category !== 'Status' && foeActive.length > 1) {
			// We check if there is a difference in base powers to note it.
			// Otherwise, it is just shown as in singles.
			// The trick is that we need to calculate it first for each Pokémon to see if it changes.
			let prevBasePower: string | null = null;
			let basePower = '';
			let difference = false;
			let basePowers = [];
			const mirrorBeam = powerMove.id === 'mirrorbeam' && serverPokemon.mirrorBeamTypes;
			for (const active of foeActive) {
				if (!active) continue;
				const targetType = mirrorBeam ? this.getMoveType(powerMove, value, false, active)[0] : powerType;
				value = this.getMoveBasePower(powerMove, targetType, value, active);
				basePower = mirrorBeam ? `${value} ${Dex.getTypeIcon(targetType)}` : `${value}`;
				if (prevBasePower === null) prevBasePower = basePower;
				if (prevBasePower !== basePower) difference = true;
				basePowers.push(TL.label(TL`Base power vs. ${active.name}`, basePower));
			}
			if (difference) {
				text += '<p>' + basePowers.join('<br />') + '</p>';
				showingMultipleBasePowers = true;
			}
			// Falls through to not to repeat code on showing the base power.
		}
		if (!showingMultipleBasePowers && powerMove.category !== 'Status') {
			let activeTarget = foeActive[0] || foeActive[1] || foeActive[2];
			if (variableCategory && value.rejuvTerrains) {
				const physical = this.getMoveBasePower({...powerMove, category: 'Physical'}, powerType, value, activeTarget).toString();
				const special = this.getMoveBasePower({...powerMove, category: 'Special'}, powerType, value, activeTarget).toString();
				text += `<p>${TL.label(TL.tag.basepower, physical === special ? physical : `${physical} (Physical) / ${special} (Special)`)}</p>`;
			} else {
				value = this.getMoveBasePower(powerMove, powerType, value, activeTarget);
				text += `<p>${TL.label(TL.tag.basepower, value)}</p>`;
			}
		}

		const accuracyTarget = value.rejuvTerrains && foeActive.length === 1 &&
			['normal', 'any', 'adjacentFoe', 'allAdjacentFoes', 'allAdjacent'].includes(powerMove.target) ? foeActive[0] : undefined;
		const accuracy = this.getMoveAccuracy(powerMove, value, accuracyTarget || undefined);
		text += `<p>${TL.label(TL.tag.accuracy, accuracy)}</p>`;
		if (zEffect) text += `<p>${TL.label(TL`Z-Effect`, zEffect)}</p>`;
		if (value.rejuvTerrains) {
			const field = this.battle.pseudoWeather.find(([name]) => name.endsWith(' Field'))?.[0] || '';
			if ((field === 'Cave Field' && powerMove.id === 'skydrop') ||
				(field === 'Desert Field' && ['aquaring', 'lifedew', 'soak'].includes(powerMove.id)) ||
				(field === 'Dimensional Field' && ['luckychant', 'teatime'].includes(powerMove.id)) ||
				(field === 'Dark Crystal Cavern Field' && ['solarbeam', 'solarblade'].includes(powerMove.id)) ||
				(field === 'Glitch Field' && ['roar', 'whirlwind'].includes(powerMove.id)) ||
				(field === 'Rainbow Field' && powerMove.id === 'nightmare') ||
				(field === 'Colosseum Field' && ['batonpass', 'encore', 'whirlwind'].includes(powerMove.id)) ||
				(field === 'Chess Board Field' && value.tryAbility('Klutz') &&
					['ancientpower', 'barrage', 'continentalcrush', 'psychic', 'secretpower', 'shatteredpsyche', 'strength'].includes(powerMove.id)) ||
				(field === 'Underwater Field' && ((powerType === 'Fire' && powerMove.category !== 'Status') || ['spicyextract', 'tarshot'].includes(powerMove.id))) ||
				(['Water Surface Field', 'Murkwater Surface Field'].includes(field) && (powerType === 'Ground' || ['spikes', 'toxicspikes'].includes(powerMove.id))) ||
				(field === 'Sky Field' && ['spikes', 'toxicspikes', 'bulldoze', 'dig', 'earthquake', 'magnitude', 'rototiller', 'stickyweb'].includes(powerMove.id)) ||
				(field === 'New World Field' && ['fissure', 'hail', 'snowscape', 'raindance', 'sunnyday', 'sandstorm'].includes(powerMove.id)) ||
				(field === 'Frozen Dimensional Field' && ['electricterrain', 'grassyterrain', 'gravity', 'magicroom', 'mistyterrain', 'psychicterrain', 'trickroom', 'wonderroom'].includes(powerMove.id)) ||
				(field === 'Dragons Den Field' && !!BattleTooltips.fieldMoves[powerMove.name]) ||
				((field === 'Swamp Field' || (!field && this.battle.hasPseudoWeather('Misty Terrain'))) && ['explosion', 'mindblown', 'selfdestruct'].includes(powerMove.id))) {
				text += `<p><strong>Fails on ${field || 'Misty Terrain'}.</strong></p>`;
			}
			if (['Water Surface Field', 'Murkwater Surface Field'].includes(field) && powerMove.id === 'ceaselessedge') {
				text += '<p>Does not set Spikes.</p>';
			}
			if (field === 'Beach Field' && (powerMove.flags.wind || ['airslash', 'firespin', 'leaftornado'].includes(powerMove.id))) {
				text += '<p>Lowers the Accuracy of all active Pokémon by 1 stage.</p>';
			}
		}

		const textDex = this.battle.rules['Rejuv Terrains'] && ['naturepower', 'terrainpulse'].includes(move.id) ?
			Dex.mod('gen9rejuvenation' as ID) : this.battle.dex;
		const moveText = textDex.text.get(move);
		if (this.battle.hardcoreMode) {
			text += `<p class="tooltip-section">${moveText.shortDesc}</p>`;
		} else {
			text += '<p class="tooltip-section">';
			let priority = move.id === 'grassyglide' && this.battle.hasPseudoWeather('Grassy Terrain') ? 1 : move.priority;
			if (this.battle.hasPseudoWeather('Deep Earth Field') && move.id === 'coreenforcer') priority = -1;
			if (move.id === 'quash' && (this.battle.hasPseudoWeather('Dimensional Field') || this.battle.hasPseudoWeather('Frozen Dimensional Field'))) priority++;
			if (this.battle.hasPseudoWeather('Chess Board Field') && serverPokemon.chessPiece === 'king') priority++;
			if (priority > 1) {
				text += TL`Nearly always moves first (priority +${priority}).` + '</p><p>';
			} else if (priority <= -1) {
				const absPriority = -priority;
				text += TL`Nearly always moves last (priority −${absPriority}).` + '</p><p>';
			} else if (priority === 1) {
				text += TL`Usually moves first (priority +${priority}).` + '</p><p>';
			}

			text += moveText.desc + '</p>';

			if ((this.battle.hasPseudoWeather('Haunted Field') && ['firespin', 'meanlook'].includes(move.id)) ||
				(this.battle.hasPseudoWeather('Flower Garden Field') && Number(this.battle.fieldState.growth) === 5 &&
					['petalblizzard', 'petaldance', 'poisonpowder', 'powder', 'sleeppowder', 'spore', 'stunspore'].includes(move.id)) ||
				(this.battle.hasPseudoWeather('Deep Earth Field') && move.id === 'gravity')) {
				move = {...move, target: 'allAdjacentFoes'};
			} else if (this.battle.hasPseudoWeather('Deep Earth Field') && move.id === 'topsyturvy') {
				move = {...move, target: 'allAdjacent'};
			} else if (this.battle.hasPseudoWeather('Water Surface Field') && move.id === 'splash') {
				move = {...move, target: 'normal'};
			}
			const displayedTarget = this.getDisplayedTarget(move);
			if (displayedTarget) {
				text += `<p>&#x25ce; ${TL.target[displayedTarget]}</p>`;
			}

			if (move.flags.defrost) {
				text += `<p class="movetag">&#x2713; ${TL.tag.defrost} <small>(${TL.tagHint.defrost})</small></p>`;
			}
			if (!move.flags.protect && !['self', 'allySide'].includes(move.target)) {
				text += `<p class="movetag">${TL.tag.bypassprotect} <small>(${TL.tagHint.bypassprotect})</small></p>`;
			}
			if (move.flags.bypasssub) {
				text += `<p class="movetag">${TL.tag.bypasssubstitute} <small>(${TL.tagHint.bypasssubstitute})</small></p>`;
			}
			if (!move.flags.reflectable && !['self', 'allySide'].includes(move.target) && move.category === 'Status') {
				text += `<p class="movetag">${TL.tag.nonreflectable} <small>(${TL.tagHint.nonreflectable})</small></p>`;
			}

			if (move.flags.contact) {
				text += `<p class="movetag">&#x2713; ${TL.tag.contact} <small>(${TL.tagHint.contact})</small></p>`;
			}
			if (move.flags.sound || (moveType === 'Grass' && value.tryAbility('Jungle Beat'))) {
				text += `<p class="movetag">&#x2713; ${TL.tag.sound} <small>(${TL.tagHint.sound})</small></p>`;
			}
			if (move.flags.powder && this.battle.gen > 5) {
				text += `<p class="movetag">&#x2713; ${TL.tag.powder} <small>(${TL.tagHint.powder})</small></p>`;
			}
			if (move.flags.punch && ability === 'ironfist') {
				text += `<p class="movetag">&#x2713; ${TL.tag.fist} <small>(${TL.tagHint.fist})</small></p>`;
			}
			if (move.flags.pulse && ability === 'megalauncher') {
				text += `<p class="movetag">&#x2713; ${TL.tag.pulse} <small>(${TL.tagHint.pulse})</small></p>`;
			}
			if (move.flags.bite && ability === 'strongjaw') {
				text += `<p class="movetag">&#x2713; ${TL.tag.bite} <small>(${TL.tagHint.bite})</small></p>`;
			}
			if ((move.recoil || move.hasCrashDamage) && ability === 'reckless') {
				text += `<p class="movetag">&#x2713; ${TL.tag.recoil} <small>(${TL.tagHint.recoil})</small></p>`;
			}
			if (move.flags.bullet) {
				text += `<p class="movetag">&#x2713; ${TL.tag.bullet} <small>(${TL.tagHint.bullet})</small></p>`;
			}
			if (move.flags.slicing) {
				text += `<p class="movetag">&#x2713; ${TL.tag.slicing} <small>(${TL.tagHint.slicing})</small></p>`;
			}
			if (move.flags.wind) {
				text += `<p class="movetag">&#x2713; ${TL.tag.wind} <small>(${TL.tagHint.wind})</small></p>`;
			}
			// RBY healing move glitch
			if (this.battle.gen === 1 && !toID(this.battle.tier).includes('stadium') &&
				['recover', 'softboiled', 'rest'].includes(move.id)) {
				const hpValues = [];
				// glitches at HP values equal to `maxHP + 1 % 256` unless they are `0 % 256`
				const hp = serverPokemon.maxhp - 255;
				if (hp > 0 && hp % 256 !== 0) {
					hpValues.push(hp);
					if (hp - 256 > 0) {
						hpValues.push(hp - 256);
					}
				}
				const hpList = hpValues.join(TL` or `);
				let failMessage = hpValues.length ? TL`Fails if current HP is ${hpList}.` : '';
				if (hpValues.includes(serverPokemon.hp)) failMessage = `<strong class="message-error">${failMessage}</strong>`;
				if (failMessage) text += `<p>${failMessage}</p>`;
			}
			if (this.battle.gen === 1 && !toID(this.battle.tier).includes('stadium') &&
				move.id === 'substitute') {
				const selfKO = serverPokemon.maxhp % 4 === 0 ? serverPokemon.maxhp / 4 : null;
				let failMessage = selfKO ? TL`KOs yourself if current HP is exactly ${selfKO}.` : '';
				if (selfKO === serverPokemon.hp) failMessage = `<strong class="message-error">${failMessage}</strong>`;
				if (failMessage) text += `<p>${failMessage}</p>`;
			}
		}

		for (const possibleTarget of foeActive) {
			if (!possibleTarget) continue;
			const effectiveness = this.getMoveEffectiveness(pokemon, move, moveType, category, possibleTarget, value);
			const target = BattleLog.escapeHTML(this.getNickname(possibleTarget));
			if (effectiveness === null) {
				// do nothing
			} else if (effectiveness === 0) {
				const effect = TL`No effect`;
				text += `<p><span class="effectiveness-icon">&times;</span> ${TL`<strong>${effect}</strong> vs. ${target}`}</p>`;
			} else if (effectiveness < 0.5) {
				const effectivenessText = effectiveness === 0.25 ? '&#x00BC;' : effectiveness;
				const effect = TL`Mostly ineffective`;
				text += `<p><span class="effectiveness-icon">&#x25BC;</span> ${TL`<strong>${effect}</strong> vs. ${target}`} <small>(${effectivenessText}&times;)</small></p>`;
			} else if (effectiveness < 1) {
				const effectivenessText = effectiveness === 0.5 ? '&#x00BD;' : effectiveness;
				const effect = TL`Not very effective`;
				text += `<p><span class="effectiveness-icon">&#x25B3;</span> ${TL`<strong>${effect}</strong> vs. ${target}`} <small>(${effectivenessText}&times;)</small></p>`;
			} else if (effectiveness > 2) {
				const effect = TL`Extremely effective`;
				text += `<p><span class="effectiveness-icon">&#x2605;</span> ${TL`<strong>${effect}</strong> vs. ${target}`} <small>(${effectiveness}&times;)</small></p>`;
			} else if (effectiveness > 1) {
				const effect = TL`Super effective`;
				text += `<p><span class="effectiveness-icon">&#x29BF;</span> ${TL`<strong>${effect}</strong> vs. ${target}`} <small>(${effectiveness}&times;)</small></p>`;
			}
		}

		return text;
	}
	getNickname(pokemon: Pokemon | ServerPokemon) {
		const ignoreNicks = this.battle.ignoreNicks || this.battle.ignoreOpponent;
		if (!ignoreNicks) return pokemon.name;
		const species = this.battle.dex.species.get(pokemon.speciesForme);
		return TL(this.battle.dex.species.get(species.baseSpecies));
	}

	/**
	 * Needs either a Pokemon or a ServerPokemon, but note that neither
	 * are guaranteed: If you hover over a possible switch-in that's
	 * never been switched in before, you'll only have a ServerPokemon,
	 * and if you hover over an opponent's pokemon, you'll only have a
	 * Pokemon.
	 *
	 * isActive is true if hovering over a pokemon in the battlefield,
	 * and false if hovering over a pokemon in the Switch menu.
	 */
	showPokemonTooltip(
		clientPokemon: Pokemon | null, serverPokemon?: ServerPokemon | null, isActive?: boolean, illusionIndex?: number
	) {
		const pokemon = clientPokemon || serverPokemon!;
		let text = '';
		let genderBuf = '';
		const gender = pokemon.gender;
		if (gender === 'M' || gender === 'F') {
			const genderName = TL.gender[gender] || gender;
			genderBuf = ` <img src="${Dex.fxPrefix}gender-${gender.toLowerCase()}.png" alt="${BattleLog.escapeHTML(genderName)}" width="7" height="10" class="pixelated" /> `;
		}

		const nickname = this.getNickname(pokemon);
		let name = BattleLog.escapeHTML(nickname);
		const speciesName = TL(this.battle.dex.species.get(pokemon.speciesForme));
		if (speciesName !== nickname) {
			// the (SPECIES) part of the nicknamespecies template, so languages control the parens
			const speciesSuffix = BattleTextParser.defaultText('fullName', { NICKNAME: '', SPECIES: speciesName });
			name += `<small>${speciesSuffix}</small>`;
		}

		let fuseBuf = pokemon.fusion ? ` <small><b>Fusion: </b>${pokemon.fusion}</small><br />` : ``;

		let fusionData = Dex.getFusionData(pokemon);
		let fangameCredit = Dex.getFangameCredit(pokemon);
		if (clientPokemon?.volatiles.formechange && clientPokemon.volatiles.transform) {
			fusionData = Dex.getFusionData({ species: clientPokemon.volatiles.formechange[1], fusion: clientPokemon.volatiles.transform[5] });
			fangameCredit = Dex.getFangameCredit({ species: clientPokemon.volatiles.formechange[1] });
		}
		let creditBuf = '';
		if (fusionData.credit) {
			creditBuf = ` <small><b>Sprite: </b>${fusionData.credit}</small><br />`;
		} else if (fangameCredit) {
			creditBuf = ` <small><b>Concept: </b>${fangameCredit[0]}<br><b>Sprite: </b>${fangameCredit[1]}</small><br />`;
		}

		let levelBuf = (pokemon.level !== 100 ? ` <small>${TL`Level`} ${pokemon.level}</small>` : ``);
		if (!illusionIndex || illusionIndex === 1) {
			text += `<h2>${name}${genderBuf}${illusionIndex ? '' : levelBuf}<br />${fuseBuf}${creditBuf}`;

			if (clientPokemon?.volatiles.formechange) {
				const forme = TL(this.battle.dex.species.get(clientPokemon.volatiles.formechange[1]));
				if (clientPokemon.volatiles.transform) {
					const fusion = clientPokemon.volatiles.transform[5] ? '/' + TL(this.battle.dex.species.get(clientPokemon.volatiles.transform[5])) : '';
					text += `<small>${TL`(Transformed into ${forme + fusion})`}</small><br />`;
				} else {
					text += `<small>${TL`(Changed forme: ${forme})`}</small><br />`;
				}
			}

			let types = serverPokemon?.terastallized ? [serverPokemon.teraType] : this.getPokemonTypes(pokemon);
			let knownPokemon = serverPokemon || clientPokemon!;

			if (pokemon.terastallized) {
				text += `<small>(Terastallized)</small><br />`;
			} else if (clientPokemon?.volatiles.typechange || clientPokemon?.volatiles.typeadd) {
				text += `<small>(Type changed)</small><br />`;
			}
			text += `<span class="textaligned-typeicons">${types.map(type => Dex.getTypeIcon(type)).join(' ')}</span>`;
			if (pokemon.terastallized) {
				const baseTypes = `<span class="textaligned-typeicons">${this.getPokemonTypes(pokemon, true).map(type => Dex.getTypeIcon(type)).join(' ')}</span>`;
				text += `&nbsp; &nbsp; <small>${TL`(base: ${baseTypes})`}</small>`;
			} else if (knownPokemon.teraType) {
				const teraType = `<span class="textaligned-typeicons">${Dex.getTypeIcon(knownPokemon.teraType)}</span>`;
				const teraTypeText = TL`Tera ${teraType}`;
				text += `&nbsp; &nbsp; <small>(${teraTypeText})</small>`;
			}
			text += `</h2>`;
		}

		if (illusionIndex) {
			text += `<p class="tooltip-section"><strong>${TL`Possible Illusion #${illusionIndex}`}</strong>${levelBuf}</p>`;
		}

		const hpName = TL.stat.hp || 'HP';
		const faintedName = TL.status.fnt || 'fainted';
		const statusName = pokemon.status ? TL.status[pokemon.status] || pokemon.status.toUpperCase() : '';
		const status = pokemon.status ?
			` <span class="status ${pokemon.status}">${statusName}</span>` : '';
		if (pokemon.fainted && pokemon.maxhp === 100) {
			text += `<p><small>${TL.label(hpName)}</small>(${faintedName})</p>`;
		} else if (pokemon.fainted) {
			text += `<p><small>${TL.label(hpName)}</small><span class="gray">0/${pokemon.maxhp} (${faintedName})</span></p>`;
		} else if (this.battle.hardcoreMode) {
			if (serverPokemon) {
				text += `<p><small>${TL.label(hpName)}</small>${serverPokemon.hp}/${serverPokemon.maxhp}${status}</p>`;
			}
		} else {
			let exacthp = '';
			if (serverPokemon) {
				exacthp = ` (${serverPokemon.hp}/${serverPokemon.maxhp})`;
			} else if (pokemon.maxhp === 48) {
				exacthp = ` <small>${TL`(${pokemon.hp}/${pokemon.maxhp} pixels)`}</small>`;
			}
			text += `<p><small>${TL.label(hpName)}</small>${Pokemon.getHPText(pokemon, this.battle.reportExactHP)}${exacthp}${status}`;
			if (clientPokemon) {
				if (pokemon.status === 'tox') {
					if (pokemon.ability === 'Poison Heal' || pokemon.ability === 'Magic Guard') {
						const percent = Math.floor(100 / 16 * Math.min(clientPokemon.statusData.toxicTurns + 1, 15));
						text += ` <small>${TL`Would take if ability removed: ${percent}%`}</small>`;
					} else {
						const percent = Math.floor(
							100 / (clientPokemon.volatiles['dynamax'] ? 32 : 16) * Math.min(clientPokemon.statusData.toxicTurns + 1, 15)
						);
						text += ` ${TL`Next damage: ${percent}%`}`;
					}
				} else if (pokemon.status === 'slp') {
					text += ` ${TL`Turns asleep: ${clientPokemon.statusData.sleepTurns}`}`;
				}
			}
			text += '</p>';
		}

		const supportsAbilities = this.battle.gen > 2 && !this.battle.tier.includes("Let's Go");

		let abilityText = '';
		if (supportsAbilities) {
			abilityText = this.getPokemonAbilityText(
				clientPokemon, serverPokemon, isActive, !!illusionIndex && illusionIndex > 1
			);
		}

		let itemText = '';
		if (serverPokemon) {
			let item = '';
			let itemEffect = '';
			if (clientPokemon?.prevItem) {
				item = 'None';
				let prevItem = TL(this.battle.dex.items.get(clientPokemon.prevItem));
				itemEffect += clientPokemon.prevItemEffect ? prevItem + ' was ' + clientPokemon.prevItemEffect : 'was ' + prevItem;
			}
			if (serverPokemon.item) item = TL(this.battle.dex.items.get(serverPokemon.item));
			if (itemEffect) itemEffect = ' (' + itemEffect + ')';
			if (item) itemText = `<small>${TL.label(TL`Item`)}</small>` + item + itemEffect;
		} else if (clientPokemon) {
			let item = '';
			let itemEffect = clientPokemon.itemEffect || '';
			if (clientPokemon.prevItem) {
				item = 'None';
				if (itemEffect) itemEffect += '; ';
				let prevItem = TL(this.battle.dex.items.get(clientPokemon.prevItem));
				itemEffect += clientPokemon.prevItemEffect ? prevItem + ' was ' + clientPokemon.prevItemEffect : 'was ' + prevItem;
			}
			if (pokemon.item) item = TL(this.battle.dex.items.get(pokemon.item));
			if (itemEffect) itemEffect = ' (' + itemEffect + ')';
			if (item) itemText = `<small>${TL.label(TL`Item`)}</small>` + item + itemEffect;
		}

		if (abilityText || itemText) {
			text += '<p>';
			text += abilityText;
			if (abilityText && itemText) {
				// ability/item on one line for your own switch tooltips, two lines everywhere else
				text += (!isActive && serverPokemon ? ' / ' : '</p><p>');
			}
			text += itemText;
			text += '</p>';
		}

		// Only display when you don't also have stats
		if (clientPokemon?.nature && !serverPokemon) {
			const nature = TL.nature[clientPokemon.nature] || clientPokemon.nature;
			let natureText = `<small>${TL.label(TL`Nature`)}</small>` + nature;
			text += `<p>${natureText}</p>`;
		}

		text += this.renderStats(clientPokemon, serverPokemon, !isActive);

		if (serverPokemon && !isActive) {
			// move list
			text += `<p class="tooltip-section">`;
			const battlePokemon = clientPokemon || this.battle.findCorrespondingPokemon(pokemon);
			for (const moveid of serverPokemon.moves) {
				const move = this.battle.dex.moves.get(moveid);
				let moveName = `&#8226; ${TL(move)}`;
				if (battlePokemon?.moveTrack) {
					for (const row of battlePokemon.moveTrack) {
						if (move.name === row[0]) {
							moveName = this.getPPUseText(row, true);
							break;
						}
					}
				}
				text += `${moveName}<br />`;
			}
			text += '</p>';
		} else if (this.battle.hardcoreMode && clientPokemon?.side.openTeamSheet && clientPokemon.moveTrack.length) {
			// move list (open team sheet, no PP usage shown)
			text += `<p class="tooltip-section">`;
			for (const [moveName] of clientPokemon.moveTrack) {
				const move = this.battle.dex.moves.get(moveName);
				text += `&#8226; ${TL(move)}<br />`;
			}
			text += `</p>`;
		} else if (!this.battle.hardcoreMode && clientPokemon?.moveTrack.length) {
			// move list (guessed)
			text += `<p class="tooltip-section">`;
			for (const row of clientPokemon.moveTrack) {
				text += `${this.getPPUseText(row)}<br />`;
			}
			if (clientPokemon.moveTrack.filter(([moveName]) => {
				if (moveName.startsWith('*')) return false;
				const move = this.battle.dex.moves.get(moveName);
				return !move.isZ && !move.isMax && move.name !== 'Mimic';
			}).length > 4) {
				text += `${TL`(More than 4 moves is usually a sign of Illusion Zoroark/Zorua.)`} `;
			}
			if (this.battle.gen === 3 && clientPokemon.moveTrack.some(([_, pp]) => typeof pp !== 'number')) {
				text += `${TL`(Pressure is not visible in Gen 3, so in certain situations, the exact amount of PP used may be unknown.)`} `;
			}
			if (this.pokemonHasClones(clientPokemon)) {
				text += `${TL`(Your opponent has two indistinguishable Pokémon, making it impossible for you to tell which one has which moves/ability/item.)`} `;
			}
			text += `</p>`;
		}
		return text;
	}

	showFieldTooltip() {
		const scene = this.battle.scene as BattleScene;
		let buf = `<table style="border: 0; border-collapse: collapse; vertical-align: top; padding: 0; width: 100%"><tr>`;

		let atLeastOne = false;
		for (const side of this.battle.sides) {
			const sideConditions = scene.sideConditionsLeft(side, true);
			if (sideConditions) atLeastOne = true;
			buf += `<td><p class="tooltip-section"><strong>${BattleLog.escapeHTML(side.name)}</strong>${sideConditions || `<br />${TL`(no conditions)`}`}</p></td>`;
		}
		buf += `</tr><table>`;
		if (!atLeastOne) buf = ``;

		let weatherbuf = scene.weatherLeft() || TL`(no weather)`;
		if (weatherbuf.startsWith('<br />')) {
			weatherbuf = weatherbuf.slice(6);
		}
		buf = `<p>${weatherbuf}</p>` + buf;
		if (this.battle.dex.modid === 'gen9mariomon') {
			buf += `<p style="border-top:1px solid #888888;">Background by <b>${window.BattleBackdropsMario[scene.backdropImage]}</b></p>`;
			if (scene.bgm) buf += `<p>\u266b <i>${window.BattleMusicMario[scene.bgm.url].title}</i> - <b>${window.BattleMusicMario[scene.bgm.url].composer}</b> \u266b</p>`;
		}
		if (this.battle.dex.modid === 'gen9rejuvenation') {
			buf += `<p style="border-top:1px solid #888888;">Background by <b>${window.BattleBackdropsRejuv[scene.backdropImage]}</b></p>`;
		}
		return `<p>${buf}</p>`;
	}

	/**
	 * Does this Pokémon's trainer have two of these Pokémon that are
	 * indistinguishable? (Same nickname, species, forme, level, gender,
	 * and shininess.)
	 */
	pokemonHasClones(pokemon: Pokemon) {
		const side = pokemon.side;
		if (side.battle.speciesClause) return false;
		for (const ally of side.pokemon) {
			if (pokemon !== ally && pokemon.searchid === ally.searchid) {
				return true;
			}
		}
		return false;
	}

	calculateModifiedStats(clientPokemon: Pokemon | null, serverPokemon: ServerPokemon, statStagesOnly?: boolean) {
		let stats = { ...serverPokemon.stats };
		let pokemon = clientPokemon || serverPokemon;
		const isPowerTrick = clientPokemon?.volatiles['powertrick'];
		for (const statName of Dex.statNamesExceptHP) {
			let sourceStatName = statName;
			if (isPowerTrick) {
				if (statName === 'atk') sourceStatName = 'def';
				if (statName === 'def') sourceStatName = 'atk';
			}
			stats[statName] = serverPokemon.stats[sourceStatName];
			if (!clientPokemon) continue;

			const clientStatName = clientPokemon.boosts.spc && (statName === 'spa' || statName === 'spd') ? 'spc' : statName;
			const boostLevel = clientPokemon.boosts[clientStatName];
			if (boostLevel) {
				let boostTable = [1, 1.5, 2, 2.5, 3, 3.5, 4];
				if (boostLevel > 0) {
					stats[statName] *= boostTable[boostLevel];
				} else {
					if (this.battle.gen <= 2) boostTable = [1, 100 / 66, 2, 2.5, 100 / 33, 100 / 28, 4];
					stats[statName] /= boostTable[-boostLevel];
				}
				stats[statName] = Math.floor(stats[statName]);
			}
		}
		if (statStagesOnly) return stats;

		const ability = toID(
			clientPokemon?.effectiveAbility(serverPokemon) ?? (serverPokemon.ability || serverPokemon.baseAbility)
		);

		// check for burn, paralysis, guts, quick feet
		if (pokemon.status) {
			if (this.battle.gen > 2 && ability === 'guts') {
				stats.atk = Math.floor(stats.atk * 1.5);
			} else if (this.battle.gen > 2 && ability === 'attunement') {
				stats.spa = Math.floor(stats.spa * 1.5);
			} else if (this.battle.gen < 2 && pokemon.status === 'brn') {
				stats.atk = Math.floor(stats.atk * 0.5);
			}

			// Paralysis is calculated later in newer generations, so we need to apply it early here
			if (this.battle.gen <= 2 && pokemon.status === 'par') {
				stats.spe = Math.floor(stats.spe * 0.25);
			}
		}

		// gen 1 doesn't support items
		if (this.battle.gen <= 1) {
			for (const statName of Dex.statNamesExceptHP) {
				if (stats[statName] > 999) stats[statName] = 999;
			}
			return stats;
		}

		let item = toID(serverPokemon.item);
		let speedHalvingEVItems = [
			'machobrace', 'poweranklet', 'powerband', 'powerbelt', 'powerbracer', 'powerlens', 'powerweight',
		];
		if (
			(ability === 'klutz' && !speedHalvingEVItems.includes(item)) ||
			this.battle.hasPseudoWeather('Magic Room') ||
			clientPokemon?.volatiles['embargo']
		) {
			item = '' as ID;
		}

		const species = this.battle.dex.species.get(serverPokemon.speciesForme).baseSpecies;
		const fusionSpecies = this.battle.dex.species.get(serverPokemon.fusion).baseSpecies;
		const isTransform = clientPokemon?.volatiles.transform;
		const speciesName = isTransform && clientPokemon?.volatiles.formechange?.[1] && this.battle.gen <= 4 ?
			this.battle.dex.species.get(clientPokemon.volatiles.formechange[1]).baseSpecies : species;

		let speedModifiers = [];

		// check for light ball, thick club, metal/quick powder
		// the only stat modifying items in gen 2 were light ball, thick club, metal powder
		if (item === 'lightball' && (speciesName === 'Pikachu' || fusionSpecies === 'Pikachu' || speciesName === 'Pikachu-Delta' || fusionSpecies === 'Pikachu-Delta') && this.battle.gen !== 4) {
			if (this.battle.gen > 4) stats.atk *= 2;
			stats.spa *= 2;
		}

		if (item === 'anchor' && (speciesName === 'Dhelmise' || fusionSpecies === 'Dhelmise')) {
			stats.atk = Math.floor(stats.atk * 1.5);
		}

		if (item === 'thickclub') {
			if (speciesName === 'Marowak' || speciesName === 'Cubone' || fusionSpecies === 'Marowak' || fusionSpecies === 'Cubone') {
				stats.atk *= 2;
			}
		}

		if ((speciesName === 'Ditto' || fusionSpecies === 'Ditto') && !(clientPokemon && 'transform' in clientPokemon.volatiles)) {
			if (item === 'quickpowder') {
				speedModifiers.push(2);
			}
			if (item === 'metalpowder') {
				if (this.battle.gen === 2) {
					stats.def = Math.floor(stats.def * 1.5);
					stats.spd = Math.floor(stats.spd * 1.5);
				} else {
					stats.def *= 2;
				}
			}
		}

		if (item === 'goombaboots' && (['Goomba', 'Goomba Stack'].includes(speciesName) || ['Goomba', 'Goomba Stack'].includes(fusionSpecies))) {
			stats.spe *= 2;
		}

		if (item === 'sturdyshell' && (['Koopa Troopa', 'Paratroopa', 'Dry Bones', 'Hammer Bro'].includes(speciesName) || ['Koopa Troopa', 'Paratroopa', 'Dry Bones', 'Hammer Bro'].includes(fusionSpecies))) {
			stats.def *= 2;
		}

		if (item === 'dandelight' && (speciesName === 'Delcatty-Temporal' || fusionSpecies === 'Delcatty-Temporal')) {
			stats.def = Math.floor(stats.def * 1.25);
			stats.spd = Math.floor(stats.spd * 1.25);
		}

		if (item === 'sharpcoral' && (['Cubone-Orion', 'Marowak-Orion'].includes(speciesName) || ['Cubone-Orion', 'Marowak-Orion'].includes(fusionSpecies))) {
			stats.atk *= 2;
		}

		if (item === 'arcanespellbook' && (['Omanyte-Orion', 'Omastar-Orion'].includes(speciesName) || ['Omanyte-Orion', 'Omastar-Orion'].includes(fusionSpecies))) {
			stats.spa *= 2;
		}

		if (item === 'focusingorb' && (speciesName === 'Clamperl-Orion' || fusionSpecies === 'Clamperl-Orion')) {
			stats.def *= 2;
			stats.spd *= 2;
		}

		if (item === 'voidheart' && (speciesName === 'Volbeat-Orion' || fusionSpecies === 'Volbeat-Orion')) {
			stats.atk = Math.floor(stats.atk * 1.5);
			stats.def = Math.floor(stats.def * 1.5);
		}

		if (item === 'radiantorb' && (speciesName === 'Illumise-Orion' || fusionSpecies === 'Illumise-Orion')) {
			stats.spa = Math.floor(stats.spa * 1.5);
			stats.spd = Math.floor(stats.spd * 1.5);
		}
		// check abilities other than Guts and Quick Feet
		// check items other than light ball, thick club, metal/quick powder
		if (this.battle.gen <= 2) {
			return stats;
		}

		let weather = this.battle.weather;
		if (this.battle.abilityActive(['Air Lock', 'Cloud Nine'])) {
			weather = '' as ID;
		}
		if (item === 'sunfloracrest' && species === 'Sunflora') weather = 'sunnyday' as ID;
		if (item === 'raikoucrest' && species === 'Raikou') weather = 'raindance' as ID;

		if (item === 'choiceband' && !clientPokemon?.volatiles['dynamax']) {
			stats.atk = Math.floor(stats.atk * 1.5);
		}
		if (ability === 'purepower' && (this.battle.dex.modid === 'gen9rejuvenation' || this.battle.rules['Rejuv Terrains']) &&
			this.battle.hasPseudoWeather('Psychic Terrain')) {
			stats.spa *= 2;
		} else if (ability === 'purepower' || ability === 'hugepower') {
			stats.atk *= 2;
		}
		if (ability === 'athenian' || ability === 'purefocus' || ability === 'genius') {
			stats.spa *= 2;
		}
		if (ability === 'sharpcoral') {
			stats.atk *= 2;
			stats.spa *= 2;
			stats.def = Math.floor(stats.def * 0.5);
			stats.spd = Math.floor(stats.spd * 0.5);
		}
		if (ability === 'hustle' || ((ability === 'gorillatactics' || (this.battle.dex.modid === 'gen9rejuvenation' && serverPokemon.innates?.includes('gorillatactics'))) && !clientPokemon?.volatiles['dynamax'])) {
			const boosted = ability === 'hustle' && (this.battle.hasPseudoWeather('Back Alley Field') || this.battle.hasPseudoWeather('City Field'));
			stats.atk = Math.floor(stats.atk * (boosted ? 1.75 : 1.5));
		}
		if (ability === 'tormented') {
			stats.spa = Math.floor(stats.spa * 1.5);
		}
		if (ability === 'superconductive' && pokemon.status === 'frb') {
			stats.atk = Math.floor(stats.atk * 1.5);
		}
		if (weather) {
			if (this.battle.gen >= 4 && this.pokemonHasType(pokemon, 'Rock') && weather === 'sandstorm') {
				stats.spd = Math.floor(stats.spd * 1.5);
			}
			if (this.pokemonHasType(pokemon, 'Ice') && weather === 'snowscape') {
				stats.def = Math.floor(stats.def * 1.5);
			}
			if (this.pokemonHasType(pokemon, 'Ice') && weather === 'hail' && this.battle.dex.modid === 'gen9soulstones') {
				stats.def = Math.floor(stats.def * 1.5);
			}
			if (ability === 'sandydefense' && weather === 'sandstorm') {
				stats.spd = Math.floor(stats.spd * 1.5);
				stats.def = Math.floor(stats.def * 1.5);
			}
			if (ability === 'sandrush' && weather === 'sandstorm') {
				speedModifiers.push(2);
			}
			if (['slushrush', 'icecleats'].includes(ability) && (weather === 'hail' || weather === 'snowscape')) {
				speedModifiers.push(2);
			}
			if (ability === 'shadowdance' && weather === 'newmoon') {
				speedModifiers.push(2);
			}
			if (ability === 'absolution' && weather === 'newmoon') {
				stats.spa = Math.floor(stats.spa * 1.5);
			}
			if (ability === 'supercell' && ['raindance', 'primordialsea', 'newmoon'].includes(weather)) {
				stats.spa = Math.floor(stats.spa * 1.5);
			}
			if (weather === 'hail' || weather === 'snowscape') {
				let allyActive = clientPokemon?.side.active;
				if (allyActive) {
					for (const ally of allyActive) {
						if (!ally || ally.fainted) continue;
						let allyAbility = this.getAllyAbility(ally);
						if (allyAbility === 'Winter Gift' && ally.getSpecies().baseSpecies === 'Cherrim-Orion') {
							stats.spa = Math.floor(stats.spa * 1.5);
							stats.spd = Math.floor(stats.spd * 1.5);
						}
					}
				}
			}
			if (item !== 'utilityumbrella') {
				if (weather === 'sunnyday' || weather === 'desolateland') {
					if (ability === 'chlorophyll') {
						speedModifiers.push(2);
					}
					if (ability === 'solarpower' && !this.battle.hasPseudoWeather('Frozen Dimensional Field')) {
						stats.spa = Math.floor(stats.spa * 1.5);
					}
					if (ability === 'orichalcumpulse') {
						stats.atk = Math.floor(stats.atk * 1.3333);
					}
					let allyActive = clientPokemon?.side.active;
					if (allyActive) {
						for (const ally of allyActive) {
							if (!ally || ally.fainted) continue;
							let allyAbility = this.getAllyAbility(ally);
							if (allyAbility === 'Flower Gift' && (ally.getSpecies().baseSpecies === 'Cherrim' || this.battle.gen <= 4)) {
								stats.atk = Math.floor(stats.atk * 1.5);
								stats.spd = Math.floor(stats.spd * 1.5);
							}
						}
					}
				}
				if (weather === 'raindance' || weather === 'primordialsea') {
					if (ability === 'swiftswim') {
						speedModifiers.push(2);
					}
				}
			}
		}
		if (ability === 'defeatist' && serverPokemon.hp <= serverPokemon.maxhp / 2) {
			stats.atk = Math.floor(stats.atk * 0.5);
			stats.spa = Math.floor(stats.spa * 0.5);
		}
		if (clientPokemon) {
			if (clientPokemon.volatiles['slowstart'] && !this.battle.hasPseudoWeather('Deep Earth Field')) {
				stats.atk = Math.floor(stats.atk * 0.5);
				speedModifiers.push(0.5);
			}
			if (ability === 'unburden' && clientPokemon.volatiles['itemremoved'] && !item) {
				speedModifiers.push(2);
			}
			for (const statName of Dex.statNamesExceptHP) {
				if (clientPokemon.volatiles['protosynthesis' + statName] || clientPokemon.volatiles['quarkdrive' + statName]) {
					if (statName === 'spe') {
						speedModifiers.push(1.5);
					} else {
						stats[statName] = Math.floor(stats[statName] * 1.3);
					}
				}
			}
		}
		if (pokemon.status) {
			if (ability === 'marvelscale') {
				stats.def = Math.floor(stats.def * 1.5);
			}
			if (ability === 'quickfeet') {
				speedModifiers.push(1.5);
			}
		}
		if (item === 'eviolite' && (this.battle.dex.species.get(serverPokemon.speciesForme).nfe || this.battle.dex.species.get(serverPokemon.fusion).nfe)) {
			stats.def = Math.floor(stats.def * 1.5);
			stats.spd = Math.floor(stats.spd * 1.5);
		}
		if (this.battle.hasPseudoWeather('Grassy Terrain')) {
			if (ability === 'grasspelt') {
				stats.def = Math.floor(stats.def * 1.5);
			}
			if (ability === 'forestking') {
				stats.spa = Math.floor(stats.spa * 1.33);
				stats.atk = Math.floor(stats.atk * 1.33);
			}
		}
		if (this.battle.hasPseudoWeather('Electric Terrain')) {
			if (ability === 'surgesurfer') {
				speedModifiers.push(2);
			}
			if (ability === 'hadronengine') {
				stats.spa = Math.floor(stats.spa * 1.3333);
			}
		}
		if (ability === 'psychoslider' && this.battle.hasPseudoWeather('Psychic Terrain')) {
			speedModifiers.push(2);
		}
		if (item === 'choicespecs' && !clientPokemon?.volatiles['dynamax']) {
			stats.spa = Math.floor(stats.spa * 1.5);
		}
		if (item === 'deepseatooth' && (species === 'Clamperl' || fusionSpecies === 'Clamperl')) {
			stats.spa *= 2;
		}
		if (item === 'dragonfang' && (species === 'Clamperl-Delta' || fusionSpecies === 'Clamperl-Delta')) {
			stats.atk *= 2;
		}
		if (item === 'souldew' && this.battle.gen <= 6 && (species === 'Latios' || species === 'Latias')) {
			stats.spa = Math.floor(stats.spa * 1.5);
			stats.spd = Math.floor(stats.spd * 1.5);
		}
		if (clientPokemon && (ability === 'plus' || ability === 'minus')) {
			let allyActive = clientPokemon.side.active;
			if ((this.battle.dex.modid === 'gen9rejuvenation' && (this.battle.hasPseudoWeather('Electric Terrain') ||
				this.battle.hasPseudoWeather('Short-Circuit Field'))) || allyActive.some(ally => ally && !ally.fainted &&
				((ability === 'plus' && ally.getSpecies().id === 'plusle' && (ally === clientPokemon ? item : toID(ally.item)) === 'pluslecrest') ||
				(ability === 'minus' && ally.getSpecies().id === 'minun' && (ally === clientPokemon ? item : toID(ally.item)) === 'minuncrest')) &&
				!this.battle.hasPseudoWeather('Magic Room') && !ally.volatiles['embargo'])) {
				stats.spa = Math.floor(stats.spa * 1.5);
			} else if (allyActive.length > 1) {
				let abilityName = (ability === 'plus' ? 'Plus' : 'Minus');
				for (const ally of allyActive) {
					if (!ally || ally === clientPokemon || ally.fainted) continue;
					let allyAbility = this.getAllyAbility(ally);
					if (allyAbility !== 'Plus' && allyAbility !== 'Minus') continue;
					if (this.battle.gen <= 4 && allyAbility === abilityName) continue;
					stats.spa = Math.floor(stats.spa * 1.5);
					break;
				}
			}
		}
		if (item === 'assaultvest') {
			stats.spd = Math.floor(stats.spd * 1.5);
		}
		if (item === 'deepseascale' && (species === 'Clamperl' || fusionSpecies === 'Clamperl')) {
			stats.spd *= 2;
		}
		if (item === 'dragonscale' && (species === 'Clamperl-Delta' || fusionSpecies === 'Clamperl-Delta')) {
			stats.def *= 2;
		}
		if (item === 'choicescarf' && !clientPokemon?.volatiles['dynamax']) {
			speedModifiers.push(1.5);
		}
		if ((item === 'ironball' && !this.battle.hasPseudoWeather('Deep Earth Field')) || item === 'anchor' || speedHalvingEVItems.includes(item)) {
			speedModifiers.push(0.5);
		}
		if (item === 'assaultarmor') {
			stats.def = Math.floor(stats.def * 1.5);
		}
		if (item === 'wisevest') {
			stats.spd = Math.floor(stats.spd * 1.1);
		}
		if (item === 'musclearmor') {
			stats.def = Math.floor(stats.def * 1.1);
		}
		if (ability === 'furcoat') {
			stats.def *= 2;
		}
		if (this.battle.abilityActive('Vessel of Ruin')) {
			if (ability !== 'vesselofruin') {
				stats.spa = Math.floor(stats.spa * 0.75);
			}
		}
		if (this.battle.abilityActive('Sword of Ruin')) {
			if (ability !== 'swordofruin') {
				stats.def = Math.floor(stats.def * 0.75);
			}
		}
		if (this.battle.abilityActive('Tablets of Ruin')) {
			if (ability !== 'tabletsofruin') {
				stats.atk = Math.floor(stats.atk * 0.75);
			}
		}
		if (this.battle.abilityActive('Beads of Ruin')) {
			if (ability !== 'beadsofruin') {
				stats.spd = Math.floor(stats.spd * 0.75);
			}
		}

		// SSB
		if (this.battle.tier.includes('Super Staff Bros')) {
			if (pokemon.name === 'Felucia') {
				speedModifiers.push(1.5);
			}
			if (ability === 'misspelled') {
				stats.spa = Math.floor(stats.spa * 1.5);
			}
			if (ability === 'fortifyingfrost' && weather === 'snowscape') {
				stats.spa = Math.floor(stats.spa * 1.5);
				stats.spd = Math.floor(stats.spd * 1.5);
			}
			if (weather === 'deserteddunes' && this.pokemonHasType(pokemon, 'Rock')) {
				stats.spd = Math.floor(stats.spd * 1.25);
			}
			if (weather === 'stormsurge' && ability === 'swiftswim') {
				speedModifiers.push(2);
			}
			if (pokemon.status && ability === 'fortifiedmetal') {
				stats.atk = Math.floor(stats.atk * 1.5);
			}
			if (ability === 'grassyemperor' && this.battle.hasPseudoWeather('Grassy Terrain')) {
				stats.atk = Math.floor(stats.atk * 1.3333);
			}
			if (ability === 'magicalmysterycharge' && this.battle.hasPseudoWeather('Electric Terrain')) {
				stats.spd = Math.floor(stats.spd * 1.5);
			}
			if (ability === 'youkaiofthedusk' || ability === 'galeguard') {
				stats.def *= 2;
			}
			if (ability === 'climatechange') {
				if (weather === 'snowscape') {
					stats.def = Math.floor(stats.def * 1.5);
					stats.spd = Math.floor(stats.spd * 1.5);
				}
				if (weather === 'sunnyday' || weather === 'desolateland') stats.spa = Math.floor(stats.spa * 1.5);
			}
			if (item !== 'utilityumbrella' && ability === 'ridethesun' &&
				(weather === 'sunnyday' || weather === 'desolateland')) {
				speedModifiers.push(2);
			}
			if (ability === 'soulsurfer' && this.battle.hasPseudoWeather('Electric Terrain')) {
				speedModifiers.push(2);
			}
			if (ability === 'orchardsgift' && this.battle.hasPseudoWeather('Grassy Terrain')) {
				stats.spa = Math.floor(stats.spa * 1.5);
				stats.spd = Math.floor(stats.spd * 1.5);
			}
			if (item === 'eviolite' && this.battle.dex.species.get(serverPokemon.speciesForme).id === 'pichuspikyeared') {
				stats.def = Math.floor(stats.def * 1.5);
				stats.spd = Math.floor(stats.spd * 1.5);
			}
			if (this.battle.abilityActive('quagofruin')) {
				if (ability !== 'quagofruin') {
					stats.def = Math.floor(stats.def * 0.85);
				}
			}
			if (this.battle.abilityActive('clodofruin')) {
				if (ability !== 'clodofruin') {
					stats.atk = Math.floor(stats.atk * 0.85);
				}
			}
			if (this.battle.abilityActive('blitzofruin')) {
				if (ability !== 'blitzofruin') {
					speedModifiers.push(0.75);
				}
			}
			if (this.battle.hasPseudoWeather('Anfield Atmosphere') && ability === 'youllneverwalkalone') {
				stats.atk = Math.floor(stats.atk * 1.25);
				stats.def = Math.floor(stats.def * 1.25);
				stats.spd = Math.floor(stats.spd * 1.25);
				speedModifiers.push(1.25);
			}
			if (clientPokemon) {
				if (clientPokemon.volatiles['boiled']) {
					stats.spa = Math.floor(stats.spa * 1.5);
				}
				for (const statName of Dex.statNamesExceptHP) {
					if (clientPokemon.volatiles['ultramystik']) {
						if (statName === 'spe') {
							speedModifiers.push(1.3);
						} else {
							stats[statName] = Math.floor(stats[statName] * 1.3);
						}
					}
				}
			}
		}
		// Rejuvenation Crests
		if (item === 'floatstone' && this.battle.hasPseudoWeather('Deep Earth Field')) speedModifiers.push(1.2);
		if (item === 'leafeoncrest' && species === 'Leafeon' && ability === 'chlorophyll' &&
			weather !== 'sunnyday' && weather !== 'desolateland') speedModifiers.push(2);
		if (ability === 'silvallycrest' && species === 'Silvally') {
			stats.atk = Math.floor(stats.atk * 1.2);
			stats.spa = Math.floor(stats.spa * 1.2);
		}
		if (item === 'goldenapple' && species === 'Pangoro') {
			stats.def = Math.floor(stats.def * 1.3);
			stats.spd = Math.floor(stats.spd * 1.3);
		}
		if (clientPokemon && (this.battle.dex.modid === 'gen9rejuvenation' || this.battle.rules['Rejuv Terrains'])) {
			for (const ally of clientPokemon.side.active) {
				if (!ally || ally.fainted || ally.getSpecies().baseSpecies !== 'Cherrim' || this.getAllyAbility(ally) !== 'Flower Gift') continue;
				const crest = !ally.volatiles['embargo'] && !this.battle.hasPseudoWeather('Magic Room') &&
					(ally === clientPokemon ? item : toID(ally.item)) === 'cherrimcrest';
				if (!crest && !this.battle.hasPseudoWeather('Flower Garden Field') && !this.battle.hasPseudoWeather('Bewitched Woods Field')) continue;
				if (weather !== 'sunnyday' && weather !== 'desolateland') {
					stats.atk = Math.floor(stats.atk * 1.5);
					stats.spd = Math.floor(stats.spd * 1.5);
				}
				if (!crest) continue;
				stats.def = Math.floor(stats.def * 1.5);
				stats.spa = Math.floor(stats.spa * 1.5);
			}
		}
		if (item === 'ariadoscrest' && species === 'Ariados') {
			speedModifiers.push(1.5)
		}
		if (item === 'cofagriguscrest' && species === 'Cofagrigus') {
			stats.spa = Math.floor(stats.spa * 1.2);
			stats.def = Math.floor(stats.def * 1.4);
		}
		if (item === 'crabominablecrest' && species === 'Crabominable') {
			stats.def = Math.floor(stats.def * 1.25);
			stats.spd = Math.floor(stats.spd * 1.25);
		}
		if (item === 'cryogonalcrest' && species === 'Cryogonal') {
			stats.spd = Math.floor(stats.spd * 1.2);
			const boost = Math.floor(serverPokemon.stats.spd * 1.2 / 10);
			stats.atk += boost;
			stats.def += boost;
			stats.spa += boost;
			stats.spe += boost;
		}
		if (item === 'electrodecrest' && serverPokemon.speciesForme === 'Electrode') {
			const boost = Math.floor(serverPokemon.stats.spe / 10);
			stats.def += boost;
			stats.spa += boost;
			stats.spd += boost;
		}
		if (item === 'gothitellecrest' && species === 'Gothitelle') stats.spa = Math.floor(stats.spa * 1.25);
		if (item === 'hypnocrest' && species === 'Hypno') stats.spa = Math.floor(stats.spa * 1.5);
		if (item === 'shiinoticcrest' && species === 'Shiinotic') stats.spd = Math.floor(stats.spd * 1.3);
		if (item === 'dusknoircrest' && species === 'Dusknoir') {
			stats.atk = Math.floor(stats.atk*1.5)
		}
		if (item === 'empoleoncrest' && species === 'Empoleon') {
			if (['hail', 'snow', 'snowscape'].includes(weather) || this.battle.hasPseudoWeather('Icy Field') || this.battle.hasPseudoWeather('Snowy Mountain Field') || this.battle.hasPseudoWeather('Frozen Dimensional Field')) {
				speedModifiers.push(2)
			}
		}
		if (item === 'magcargocrest' && species === 'Magcargo') stats.spa = Math.floor(stats.spa * 1.2);
		if (item === 'noctowlcrest' && species === 'Noctowl') {
			stats.def = Math.floor(stats.def * 1.3)
		}
		if (item === 'oricoriocrest' && species === 'Oricorio') {
			stats.spa = Math.floor(stats.spa * 1.25)
			speedModifiers.push(1.25)
		}
		if (item === 'phionecrest' && species === 'Phione') {
			stats.def = Math.floor(stats.def * 1.5)
			stats.spd = Math.floor(stats.spd * 1.5)
		}
		if (item === 'relicanthcrest' && species === 'Relicanth') {
			stats.atk = Math.floor(stats.atk * 1.25)
			stats.spd = Math.floor(stats.spd * 1.35)
		}
		if (item === 'sevipercrest' && species === 'Seviper') {
			speedModifiers.push(1.5)
		}
		if (item === 'simipourcrest' && species === 'Simipour') {
			stats.atk = Math.floor(stats.atk * 1.2)
			stats.spa = Math.floor(stats.spa * 1.2)
		}
		if (item === 'simisagecrest' && species === 'Simisage') {
			stats.atk = Math.floor(stats.atk * 1.2)
			stats.spa = Math.floor(stats.spa * 1.2)
		}
		if (item === 'simisearcrest' && species === 'Simisear') {
			stats.atk = Math.floor(stats.atk * 1.2)
			stats.spa = Math.floor(stats.spa * 1.2)
		}
		if (item === 'skuntankcrest' && species === 'Skuntank') {
			stats.atk = Math.floor(stats.atk * 1.2)
			stats.spa = Math.floor(stats.spa * 1.2)
		}
		if (item === 'stantlercrest' && ['Stantler', 'Wyrdeer'].includes(species)) {
			stats.atk = Math.floor(stats.atk * 1.5)
		}
		if (item === 'whiscashcrest' && species === 'Whiscash') {
			stats.atk = Math.floor(stats.atk * 1.2)
			stats.spa = Math.floor(stats.spa * 1.2)
		}
		
		// Rejuvenation
		if (this.battle.dex.modid === 'gen9rejuvenation') {
			
			//Abilities
			if (ability === 'lunaridol' && (weather === 'hail' || weather === 'snowscape')) {
				stats.spa = Math.floor(stats.spa * 1.5);
			}
			if (ability === 'solaridol' && (weather === 'sunnyday' || weather === 'desolateland')) {
				stats.atk = Math.floor(stats.atk * 1.5);
			}
		}
		if (this.battle.dex.modid === 'gen9rejuvenation' || this.battle.rules['Rejuv Terrains']) {
			// Terrain Interactions
			const field = this.battle.pseudoWeather.find(([name]) => name.endsWith(' Field'))?.[0] || '';
			if (!field && this.battle.hasPseudoWeather('Psychic Terrain') && ability === 'telepathy') speedModifiers.push(2);
			if (field === 'Flower Garden Field' && Number(this.battle.fieldState.growth) >= 4 &&
				ability === 'chlorophyll' && !(item === 'leafeoncrest' && species === 'Leafeon') &&
				!['sunnyday', 'desolateland'].includes(weather)) speedModifiers.push(2);
			if (ability === 'sandrush' && weather !== 'sandstorm' && ['Desert Field', 'Beach Field'].includes(field)) speedModifiers.push(2);
			if (ability === 'slushrush' && !['hail', 'snowscape'].includes(weather) &&
				['Icy Field', 'Frozen Dimensional Field', 'Snowy Mountain Field'].includes(field)) speedModifiers.push(2);
			if (ability === 'grasspelt' && field === 'Forest Field' && !this.battle.hasPseudoWeather('Grassy Terrain')) {
				stats.def = Math.floor(stats.def * 1.5);
			}
			if (this.battle.hasPseudoWeather('Deux Finalis Field') && !['raindance', 'primordialsea'].includes(this.battle.weather) &&
				!this.battle.abilityActive(['Damp']) && ((['Dark', 'Dragon', 'Normal'] as const).some(type => this.pokemonHasType(pokemon, type)) ||
				['aurabreak', 'darkaura', 'fairyaura', 'purifyingsalt'].includes(ability))) {
				stats.def = Math.floor((stats.def * 5324 + 2047) / 4096);
				stats.spd = Math.floor((stats.spd * 5324 + 2047) / 4096);
			}
			if (this.battle.hasPseudoWeather('Electric Terrain') &&
				(ability === 'steadfast' || (!field && !pokemon.status && ability === 'quickfeet'))) {
				speedModifiers.push(1.5);
			}
			if (ability === 'marvelscale' && !pokemon.status && ['Misty Terrain', 'Rainbow Field', 'Fairy Tale Field',
				'Dragons Den Field', 'Starlight Arena Field', 'Deux Finalis Field'].some(field => this.battle.hasPseudoWeather(field))) {
				stats.def = Math.floor(stats.def * 1.5);
			}			
			const waterSurface = ['Water Surface Field', 'Murkwater Surface Field'].includes(field) && clientPokemon?.isGrounded(serverPokemon);
			if ((waterSurface || field === 'Underwater Field') && ability === 'swiftswim' && !['raindance', 'primordialsea'].includes(weather)) {
				speedModifiers.push(2);
			}
			if ((waterSurface || field === 'Short-Circuit Field') && ability === 'surgesurfer' && !this.battle.hasPseudoWeather('Electric Terrain')) {
				speedModifiers.push(2);
			}
			if (this.battle.hasPseudoWeather('Misty Terrain') && this.pokemonHasType(pokemon, 'Fairy')) {
				stats.spd = Math.floor(stats.spd * 1.5);
			}
			if ((this.battle.hasPseudoWeather('Icy Field') || this.battle.hasPseudoWeather('Snowy Mountain Field')) &&
				this.pokemonHasType(pokemon, 'Ice') && weather === 'hail') {
				stats.def = Math.floor(stats.def * 1.5)
			}
			if (waterSurface && !this.pokemonHasType(pokemon, 'Water') && !['surgesurfer', 'swiftswim'].includes(ability)) {
				speedModifiers.push(0.75)
			}
			if (this.battle.hasPseudoWeather('Underwater Field') && !this.pokemonHasType(pokemon, 'Water') && !['eelevate', 'steelworker', 'swiftswim'].includes(ability)) {
				speedModifiers.push(0.5)
			}
			if (this.battle.hasPseudoWeather('Dark Crystal Cavern Field') ||
				this.battle.hasPseudoWeather('Crystal Cavern Field') || this.battle.hasPseudoWeather('Rainbow Field')) {
				let modifier = ability === 'prismarmor' ? 1.33 : 1;
				if (this.battle.hasPseudoWeather('Dark Crystal Cavern Field') &&
					(this.pokemonHasType(pokemon, 'Dark') || this.pokemonHasType(pokemon, 'Ghost'))) modifier *= 1.5;
				modifier = Math.floor(modifier * 4096);
				stats.def = Math.floor((stats.def * modifier + 2047) / 4096);
				stats.spd = Math.floor((stats.spd * modifier + 2047) / 4096);
			}
			if (this.battle.hasPseudoWeather('Dragons Den Field') && this.pokemonHasType(pokemon, 'Dragon')) {
				stats.def = Math.floor(stats.def * 1.3)
				stats.spd = Math.floor(stats.spd * 1.3)
			}
			if (this.battle.hasPseudoWeather('Desert Field') && this.pokemonHasType(pokemon, 'Ground')) stats.spd = Math.floor(stats.spd * 1.5);
			if (this.battle.hasPseudoWeather('New World Field')) {
				if (clientPokemon?.isGrounded(serverPokemon)) {
					speedModifiers.push(0.75);
				} else if (clientPokemon) {
					stats.def = Math.floor(stats.def * 0.9);
					stats.spd = Math.floor(stats.spd * 0.9);
				}
				if (ability === 'hadronengine' && !this.battle.hasPseudoWeather('Electric Terrain')) stats.spa = Math.floor(stats.spa * 1.3333);
				if (ability === 'orichalcumpulse' && weather !== 'sunnyday' && weather !== 'desolateland') stats.atk = Math.floor(stats.atk * 1.3333);
			}
			if (this.battle.hasPseudoWeather('Blessed Field') && ability === 'purifyingsalt') {
				stats.atk = Math.floor(stats.atk * 1.5);
				stats.spa = Math.floor(stats.spa * 1.5);
			}
			if ((this.battle.hasPseudoWeather('Dimensional Field') || this.battle.hasPseudoWeather('Frozen Dimensional Field')) && this.pokemonHasType(pokemon, 'Ghost')) {
				stats.def = Math.floor(stats.def * 1.5);
				stats.spd = Math.floor(stats.spd * 1.5);
			}
			if (this.battle.hasPseudoWeather('Frozen Dimensional Field') && this.pokemonHasType(pokemon, 'Ice')) {
				stats.def = Math.floor(stats.def * 1.2)
				stats.spd = Math.floor(stats.spd * 1.2)
			}
			if (this.battle.hasPseudoWeather('Frozen Dimensional Field') && this.pokemonHasType(pokemon, 'Fire')) {
				stats.def = Math.floor(stats.def * 0.8)
				stats.spd = Math.floor(stats.spd * 0.8)
			}

		}

		const sideConditions = this.battle.mySide.sideConditions;
		if (sideConditions['tailwind']) {
			speedModifiers.push(2);
		}
		if (sideConditions['grasspledge']) {
			speedModifiers.push(0.25);
		}

		let chainedSpeedModifier = 1;
		for (const modifier of speedModifiers) {
			chainedSpeedModifier *= modifier;
		}
		// Chained modifiers round down on 0.5
		stats.spe *= chainedSpeedModifier;
		stats.spe = stats.spe % 1 > 0.5 ? Math.ceil(stats.spe) : Math.floor(stats.spe);

		if (pokemon.status === 'par' && ability !== 'quickfeet' && !(item === 'suicunecrest' && species === 'Suicune')) {
			if (this.battle.gen > 6) {
				stats.spe = Math.floor(stats.spe * 0.5);
			} else {
				stats.spe = Math.floor(stats.spe * 0.25);
			}
		}

		return stats;
	}

	renderStats(clientPokemon: Pokemon | null, serverPokemon?: ServerPokemon | null, short?: boolean) {
		const isTransformed = clientPokemon?.volatiles.transform;
		if (!serverPokemon || isTransformed) {
			if (!clientPokemon) throw new Error('Must pass either clientPokemon or serverPokemon');
			let { min, ev0, ev84, ev252, max } = this.getSpeedRange(clientPokemon);
			const speedName = TL.statShort.spe || 'Spe';
			const speedRange = TL`${min} to ${max}`;
			if (this.battle.gen < 3) {
				const beforeStatStages = TL`(before stat stage changes)`;
				if (this.battle.tier.includes('Random')) {
					return `<p><small>${speedName}</small> ${max} <small>${beforeStatStages}</small></p>`;
				}
				return `<p><small>${speedName}</small> ${speedRange} <small>${beforeStatStages}</small></p>`;
			}
			const beforeExternalModifiers = TL`(before external modifiers)`;
			if (this.battle.tier.includes('Random')) {
				return `<p><small>${speedName}</small> ${min}${TL` or `}${ev84} <small>${beforeExternalModifiers}</small></p>`;
			} else if (this.battle.tier.includes("Let's Go")) {
				return `<p><small>${speedName}</small> ${min}<small class="gray">&ndash;${ev0}&ndash;</small>${max} <small>${beforeExternalModifiers}</small></p>`;
			} else if (clientPokemon.nature) {
				// Nature already taken into account in min/max
				return `<p><small>${speedName}</small> ${speedRange} <small>${beforeExternalModifiers}</small></p>`;
			} else {
				return `<p><small>${speedName}</small> ${min}<small class="gray">&ndash;${ev0}&ndash;${ev252}&ndash;</small>${max}<br><small>${beforeExternalModifiers}</small></p>`;
			}
		}
		const stats = serverPokemon.stats;
		console.log(clientPokemon)
		console.log(serverPokemon)
		const modifiedStats = this.calculateModifiedStats(clientPokemon, serverPokemon);

		let buf = '<p>';

		if (!short) {
			let hasModifiedStat = false;
			for (const statName of Dex.statNamesExceptHP) {
				if (this.battle.gen === 1 && statName === 'spd') continue;
				let statLabel = this.battle.gen === 1 && statName === 'spa' ? 'spc' : statName;
				buf += statName === 'atk' ? '<small>' : '<small> / ';
				buf += `${TL.statShort[statLabel] || statLabel}&nbsp;</small>`;
				buf += `${stats[statName]}`;
				if (modifiedStats[statName] !== stats[statName]) hasModifiedStat = true;
			}
			buf += '</p>';

			if (!hasModifiedStat) return buf;

			buf += `<p><small>${TL`(After stat modifiers:)`}</small></p>`;
			buf += '<p>';
		}

		for (const statName of Dex.statNamesExceptHP) {
			if (this.battle.gen === 1 && statName === 'spd') continue;
			let statLabel = this.battle.gen === 1 && statName === 'spa' ? 'spc' : statName;
			buf += statName === 'atk' ? '<small>' : '<small> / ';
			buf += `${TL.statShort[statLabel] || statLabel}&nbsp;</small>`;
			if (modifiedStats[statName] === stats[statName]) {
				buf += `${modifiedStats[statName]}`;
			} else if (modifiedStats[statName] < stats[statName]) {
				buf += `<strong class="stat-lowered">${modifiedStats[statName]}</strong>`;
			} else {
				buf += `<strong class="stat-boosted">${modifiedStats[statName]}</strong>`;
			}
		}
		buf += '</p>';
		return buf;
	}

	getPPUseText(moveTrackRow: [string, PPState], showKnown?: boolean) {
		let [moveName, ppUsed] = moveTrackRow;
		let move;
		let maxpp;
		if (moveName.startsWith('*')) {
			// Transformed move
			move = this.battle.dex.moves.get(moveName.substr(1));
			maxpp = 5;
		} else {
			move = this.battle.dex.moves.get(moveName);
			maxpp = (move.pp === 1 || move.noPPBoosts ? move.pp : move.pp * 8 / 5);
			if (this.battle.gen < 3) maxpp = Math.min(61, maxpp);
			if (this.battle.tier.includes('Champions')) {
				let pp = move.pp > 20 ? 20 : move.pp;
				maxpp = (pp === 1 || move.noPPBoosts) ? pp : (pp / 5 + 1) * 4;
			}
		}
		const bullet = moveName.startsWith('*') || move.isZ ? '<span style="color:#888">&#8226;</span>' : '&#8226;';
		if (ppUsed === Infinity) {
			return `${bullet} ${TL(move)} <small>(0/${maxpp})</small>`;
		}
		if (ppUsed || moveName.startsWith('*')) {
			if (typeof ppUsed === 'number') {
				return `${bullet} ${TL(move)} <small>(${maxpp - ppUsed}/${maxpp})</small>`;
			} else {
				const low = `${maxpp - ppUsed[0]}/${maxpp}`;
				const high = `${maxpp - ppUsed[1]}/${maxpp}`;
				const range = TL`(${low} to ${high})`;
				return `${bullet} ${TL(move)} <small>${range}</small>`;
			}
		}
		return `${bullet} ${TL(move)} ${showKnown ? ` <small>${TL`(revealed)`}</small>` : ''}`;
	}

	ppUsed(move: Dex.Move, pokemon: Pokemon) {
		for (let [moveName, ppUsed] of pokemon.moveTrack) {
			if (moveName.startsWith('*')) moveName = moveName.substr(1);
			if (move.name === moveName) return ppUsed;
		}
		return 0;
	}

	/**
	 * Calculates possible Speed stat range of an opponent
	 */
	getSpeedRange(pokemon: Pokemon): { min: number, ev0: number, ev84: number, ev252: number, max: number } {
		const tr = Math.trunc || Math.floor;
		const species = pokemon.getSpecies();
		let rules = this.battle.rules;
		let baseSpe = species.baseStats.spe;
		if (pokemon.fusion) baseSpe = Math.floor((baseSpe / 3) + (this.battle.dex.species.get(pokemon.fusion).baseStats.spe * 2 / 3));
		if (rules['Scalemons Mod']) {
			const bstWithoutHp = species.bst - species.baseStats.hp;
			const scale = 600 - species.baseStats.hp;
			baseSpe = tr(baseSpe * scale / bstWithoutHp);
			if (baseSpe < 1) baseSpe = 1;
			if (baseSpe > 255) baseSpe = 255;
		}
		if (rules['Frantic Fusions Mod']) {
			const fusionSpecies = this.battle.dex.species.get(pokemon.name);
			if (fusionSpecies.exists && fusionSpecies.name !== species.name) {
				baseSpe += tr(fusionSpecies.baseStats.spe / 4);
				if (baseSpe < 1) baseSpe = 1;
				if (baseSpe > 255) baseSpe = 255;
			}
		}
		if (rules['Flipped Mod']) {
			baseSpe = species.baseStats.hp;
			if (baseSpe < 1) baseSpe = 1;
			if (baseSpe > 255) baseSpe = 255;
		}
		if (rules['350 Cup Mod'] && species.bst <= 350) {
			baseSpe *= 2;
			if (baseSpe < 1) baseSpe = 1;
			if (baseSpe > 255) baseSpe = 255;
		}
		let level = pokemon.volatiles.transform?.[4] || pokemon.level;
		let tier = this.battle.tier;
		let gen = this.battle.gen;
		let isCGT = tier.includes('Computer-Generated Teams');

		let minNatureMult = 0.9;
		let maxNatureMult = 1.1;
		if (tier.includes('Random')) {
			minNatureMult = 1;
			maxNatureMult = 1;
		}
		if (pokemon.nature) {
			let natureVals = BattleNatures[pokemon.nature];
			if (natureVals.minus === 'spe') maxNatureMult = 0.9;
			else if (natureVals.plus === 'spe') minNatureMult = 1.1;
			else {
				minNatureMult = 1;
				maxNatureMult = 1;
			}
		}

		let min;
		let ev0;
		let ev84;
		let ev252;
		let max;
		if (tier.includes("Let's Go")) {
			min = tr(tr(tr(2 * baseSpe * level / 100 + 5) * minNatureMult) * tr((70 / 255 / 10 + 1) * 100) / 100);
			ev0 = tr(tr(tr((2 * baseSpe + 31) * level / 100 + 5)) * tr((70 / 255 / 10 + 1) * 100) / 100);
			ev84 = tr(tr(tr((2 * baseSpe + 31) * level / 100 + 5)) * tr((70 / 255 / 10 + 1) * 100) / 100);
			ev252 = tr(tr(tr((2 * baseSpe + 31 + 63) * level / 100 + 5)) * tr((70 / 255 / 10 + 1) * 100) / 100);
			max = tr(tr(tr((2 * baseSpe + 31) * level / 100 + 5) * maxNatureMult) * tr((70 / 255 / 10 + 1) * 100) / 100);
			if (tier.includes('No Restrictions')) max += 200;
			else if (tier.includes('Random')) max += 20;
		} else if (tier.includes('Champions')) {
			min = tr(minNatureMult * (baseSpe + 20));
			ev0 = tr((2 * baseSpe + 31) * level / 100) + 5;
			ev84 = tr((2 * baseSpe + 31 + 21) * level / 100) + 5;
			ev252 = tr(baseSpe + 32 + 20);
			max = tr(maxNatureMult * (baseSpe + 32 + 20));
		} else if (gen < 3) {
			max = tr((2 * baseSpe + 30 + 63) * level / 100 + 5);
			ev252 = max;
			ev84 = 0;
			ev0 = tr((2 * baseSpe + 30) * level / 100 + 5);
			min = isCGT ? max : tr(2 * baseSpe * level / 100 + 5);
		} else {
			max = tr(tr((2 * baseSpe + 94) * level / 100 + 5) * maxNatureMult);
			ev252 = tr(tr((2 * baseSpe + 94) * level / 100 + 5));
			ev84 = tr(tr((2 * baseSpe + 31 + 21) * level / 100 + 5));
			ev0 = tr(tr((2 * baseSpe + 31) * level / 100 + 5));
			min = isCGT ? max : tr(tr(2 * baseSpe * level / 100 + 5) * minNatureMult);
		}
		return { min, ev0, ev84, ev252, max };
	}

	/**
	 * Gets the proper current type for moves with a variable type.
	 */
	getMoveType(
		move: Dex.Move, value: ModifiableValue, forMaxMove?: boolean | Dex.Move, target?: Pokemon
	): [Dex.TypeName, Dex.CategoryName] {
		const pokemon = value.pokemon;
		const serverPokemon = value.serverPokemon;

		let moveType = move.type;
		let category = move.category;
		if (category === 'Status' && forMaxMove) return ['Normal', 'Status']; // Max Guard
		// can happen in obscure situations
		if (!pokemon) return [moveType, category];

		let pokemonTypes = pokemon.getTypeList(serverPokemon);
		const rejuv = this.battle.dex.modid === 'gen9rejuvenation';
		value.reset();
		if (rejuv && move.id === 'unleashedpower') moveType = serverPokemon.hpType || 'Normal';
		if (rejuv && move.id === 'struggle') moveType = '???';
		if (rejuv && ['gildedarrow', 'gildedhelix'].includes(move.id)) {
			moveType = pokemonTypes[1] && !['Dark', 'Fairy'].includes(pokemonTypes[1]) ? pokemonTypes[1] : pokemonTypes[0];
		}
		if (rejuv && move.id === 'superumdmove' && pokemonTypes.includes('???')) moveType = '???';
		if (rejuv && move.id === 'blindingspeed') {
			moveType = toID(pokemonTypes[0]) === 'bird' ? '???' : pokemonTypes[0];
			if (moveType === '???' && pokemonTypes[1]) moveType = pokemonTypes[1];
		}
		if (move.id === 'mirrorbeam' && !forMaxMove && serverPokemon.mirrorBeamTypes?.length) {
			const types = serverPokemon.mirrorBeamTypes;
			moveType = types[types.length - 1];
			target ||= pokemon.side.foe.active.find(foe => foe && !foe.fainted) || undefined;
			if (target) {
				const item = this.battle.hasPseudoWeather('Magic Room') || target.volatiles['embargo'] || target.effectiveAbility() === 'Klutz' ? '' : target.item;
				const ignoreImmunity = item === 'Ring Target' || this.battle.hasPseudoWeather('Inverse Field');
				let best = 0;
				for (const type of types) {
					if (type === 'Ground' && !target.isGrounded(undefined, ignoreImmunity)) continue;
					let factor = 1;
					for (const targetType of target.getTypeList()) {
						const matchup = this.battle.dex.types.get(targetType).damageTaken?.[type] || 0;
						if (matchup === Dex.IMMUNE && (ignoreImmunity || type === 'Ground' ||
							(type === 'Dragon' && this.battle.hasPseudoWeather('Glitch Field')) ||
							(targetType === 'Ghost' && (target.volatiles['foresight'] || target.volatiles['odorsleuth'])) ||
							(targetType === 'Dark' && target.volatiles['miracleeye']))) continue;
						factor *= [1, 2, 0.5, 0][matchup];
					}
					if (factor > best) {
						best = factor;
						moveType = type;
					}
				}
			}
		}
		if (move.id === 'revelationdance') {
			moveType = pokemonTypes[0];
			if (pokemonTypes[0] === '???' || pokemonTypes[0] === 'Bird' as any) {
				moveType = pokemonTypes[1] || pokemonTypes[0];
			}
		}
		// Moves that require an item to change their type.
		let item = this.battle.dex.items.get(value.itemName);
		if (value.rejuvTerrains && move.id === 'multiattack' && pokemon.getSpecies().baseSpecies === 'Silvally' &&
			['New World Field', 'Blessed Field', 'Glitch Field'].some(field => this.battle.hasPseudoWeather(field))) moveType = pokemonTypes[0];
		if (value.rejuvTerrains && move.id === 'judgment' && pokemon.getSpecies().baseSpecies === 'Arceus' &&
			this.battle.hasPseudoWeather('New World Field')) moveType = pokemonTypes[0];
		if (move.id === 'multiattack' && item.onMemory) {
			if (value.itemModify(0)) moveType = item.onMemory;
		}
		if ((move.id === 'judgment' || (rejuv && move.id === 'multipulse')) && item.onPlate && !item.zMoveType) {
			if (value.itemModify(0)) moveType = item.onPlate;
		}
		if (move.id === 'technoblast' && item.onDrive) {
			if (value.itemModify(0)) moveType = item.onDrive;
		}
		if (move.id === 'naturalgift' && item.naturalGift) {
			if (value.itemModify(0)) moveType = item.naturalGift.type;
		}
		// Weather and pseudo-weather type changes.
		if (move.id === 'weatherball') {
			if (value.abilityModify(0, 'Mega Sol')) {
				moveType = 'Fire';
			} else if (value.weatherModify(0)) {
				if (rejuv && value.weatherName === 'Rain Dance' && !value.tryItem('Utility Umbrella')) moveType = 'Water';
				else if (rejuv && value.weatherName === 'Sunny Day' && !value.tryItem('Utility Umbrella')) moveType = 'Fire';
				else switch (this.battle.weather) {
				case 'sunnyday':
				case 'desolateland':
					if (value.tryItem('Utility Umbrella')) break;
					moveType = 'Fire';
					break;
				case 'raindance':
				case 'primordialsea':
					if (value.tryItem('Utility Umbrella')) break;
					moveType = 'Water';
					break;
				case 'sandstorm':
					moveType = 'Rock';
					break;
				case 'hail':
				case 'snow':
				case 'snowscape':
					moveType = 'Ice';
					break;
				case 'deltastream':
					if (rejuv && this.battle.hasPseudoWeather('Sky Field')) moveType = 'Flying';
					break;
				case 'shadowsky':
					if (rejuv) moveType = '???';
					break;
				case 'newmoon':
					if (!rejuv) moveType = 'Dark';
					break;
				case 'thunderstorm':
					if (!rejuv) moveType = 'Electric';
					break;
				}
			}
		}
		if (move.id === 'terrainpulse' && (value.rejuvTerrains || pokemon.isGrounded(serverPokemon))) {
			const terrain = this.battle.pseudoWeather.find(([name]) => name.endsWith(' Terrain'))?.[0] || '';
			const field = terrain || (value.rejuvTerrains && this.battle.pseudoWeather.find(([name]) => name.endsWith(' Field'))?.[0]) || '';
			moveType = BattleTooltips.fieldMoves[field]?.[1] || 'Normal';
			if (field === 'Crystal Cavern Field') moveType = this.battle.fieldState.crystalType || '???';
		}
		if (move.id === 'terablast' && (rejuv || pokemon.terastallized)) {
			moveType = (pokemon.terastallized || pokemonTypes[0]) as Dex.TypeName;
		}
		if (move.id === 'terastarstorm' && pokemon.getSpeciesForme() === 'Terapagos-Stellar') {
			moveType = 'Stellar';
		}

		// Aura Wheel as Morpeko-Hangry changes the type to Dark
		if (move.id === 'aurawheel' && [pokemon.getSpeciesForme(), pokemon.fusion].includes('Morpeko-Hangry')) {
			moveType = 'Dark';
		}
		// Raging Bull's type depends on the Tauros forme
		if (move.id === 'ragingbull') {
			const forme = pokemon.getSpeciesForme().includes('Tauros-Paldea') ? pokemon.getSpeciesForme() : pokemon.fusion;
			switch (forme) {
			case 'Tauros-Paldea-Combat':
				moveType = 'Fighting';
				break;
			case 'Tauros-Paldea-Blaze':
				moveType = 'Fire';
				break;
			case 'Tauros-Paldea-Aqua':
				moveType = 'Water';
				break;
			}
		}
		// Ivy Cudgel's type depends on the Ogerpon forme
		if (move.id === 'ivycudgel') {
			const forme = pokemon.getSpeciesForme().includes('Ogerpon') ? pokemon.getSpeciesForme() : pokemon.fusion;
			switch (forme) {
			case 'Ogerpon-Wellspring': case 'Ogerpon-Wellspring-Tera':
				moveType = 'Water';
				break;
			case 'Ogerpon-Hearthflame': case 'Ogerpon-Hearthflame-Tera':
				moveType = 'Fire';
				break;
			case 'Ogerpon-Cornerstone': case 'Ogerpon-Cornerstone-Tera':
				moveType = 'Rock';
				break;
			}
		}

		// Other abilities that change the move type.
		const noTypeOverride = [
			'judgment', 'multiattack', 'naturalgift', 'revelationdance', 'struggle', 'technoblast', 'terrainpulse', 'weatherball',
		];
		const allowTypeOverride = !noTypeOverride.includes(move.id) && (move.id !== 'terablast' || !pokemon.terastallized);
		if (allowTypeOverride) {
			if (this.battle.rules['Revelationmons Mod']) {
				const [types] = pokemon.getTypes(serverPokemon);
				for (let i = 0; i < types.length; i++) {
					if (serverPokemon.moves[i] && move.id === toID(serverPokemon.moves[i])) {
						moveType = types[i];
					}
				}
			}

			if (!(move.isZ && move.category !== 'Status') && !move.id.startsWith('hiddenpower')) {
				if (moveType === 'Normal') {
					if (value.abilityModify(0, 'Aerilate')) moveType = 'Flying';
					if (value.abilityModify(0, 'Dragonize')) moveType = 'Dragon';
					if (value.abilityModify(0, 'Galvanize')) moveType = 'Electric';
					if (!(value.rejuvTerrains && this.battle.hasPseudoWeather('Glitch Field')) && value.abilityModify(0, 'Pixilate')) moveType = 'Fairy';
					if (value.abilityModify(0, 'Refrigerate')) moveType = 'Ice';
					if (value.abilityModify(0, 'Intoxicate')) moveType = 'Poison';
					if (value.abilityModify(0, 'Atomizate')) moveType = 'Nuclear';
					if (value.abilityModify(0, 'Energizate')) moveType = 'Electric';
					if (value.abilityModify(0, 'Transmutate')) moveType = 'Psychic';
					if (value.abilityModify(0, 'Dark Matter')) moveType = 'Cosmic';
					if (this.battle.dex.modid === 'gen9soulstones' && value.abilityModify(0, 'Illuminate')) moveType = 'Light';
				}
				if (moveType === 'Rock') {
					if (value.abilityModify(0, 'Foundry')) moveType = 'Fire';
				}
				if (moveType === 'Light') {
					if (value.abilityModify(0, 'Black Light')) moveType = 'Dark';
				}
				if (moveType === 'Dark') {
					if (value.abilityModify(0, 'Whiteout')) moveType = 'Light';
				}
				if (value.abilityModify(0, 'Normalize')) moveType = 'Normal';
			}

			// There aren't any max moves with the sound flag, but if there were, Liquid Voice would make them water type
			const isSound = !!(
				forMaxMove ?
					this.getMaxMoveFromType(moveType, forMaxMove !== true && forMaxMove || undefined) : move
			).flags['sound'];
			if (isSound && value.abilityModify(0, 'Liquid Voice')) {
				moveType = value.rejuvTerrains && this.battle.hasPseudoWeather('Icy Field') ? 'Ice' : 'Water';
			}
		}
		if (rejuv && moveType === 'Normal' && item.id.endsWith('crest')) {
			const species = pokemon.getSpecies(serverPokemon);
			if (item.id === 'sawsbuckcrest' && species.baseSpecies === 'Sawsbuck' && value.tryItem(item.name)) {
				moveType = species.id === 'sawsbucksummer' ? 'Fire' : species.id === 'sawsbuckautumn' ? 'Ground' :
					species.id === 'sawsbuckwinter' ? 'Ice' : 'Water';
			} else if (allowTypeOverride && !move.isZ && item.id === species.id + 'crest' && value.tryItem(item.name)) {
				if (species.id === 'luxray') moveType = 'Electric';
				if (species.id === 'simisage') moveType = 'Fire';
				if (species.id === 'simisear') moveType = 'Water';
				if (species.id === 'simipour') moveType = 'Grass';
			}
		}

		if (rejuv && (['beasthunter', 'photongeyser', 'lightthatburnsthesky', 'terablast'].includes(move.id) ||
			(move.id === 'multiattack' && pokemon.getSpecies(serverPokemon).baseSpecies === 'Silvally' && value.tryAbility('Silvally Crest')) ||
			(move.id === 'terastarstorm' && pokemon.getSpeciesForme() === 'Terapagos-Stellar'))) {
			const stats = this.calculateModifiedStats(pokemon, serverPokemon);
			if (this.battle.hasPseudoWeather('Glitch Field')) stats.spa = Math.max(stats.spa, stats.spd);
			if (value.tryAbility('Flare Boost') && !this.battle.hasPseudoWeather('Frozen Dimensional Field') &&
				(pokemon.status === 'brn' || this.battle.hasPseudoWeather('Volcanic Field') || this.battle.hasPseudoWeather('Infernal Field'))) stats.spa *= 1.5;
			for (const ally of pokemon.side.active) {
				if (ally && ally !== pokemon && ally.effectiveAbility() === 'Battery') {
					stats.spa *= this.battle.hasPseudoWeather('Electric Terrain') && !this.battle.pseudoWeather.some(([name]) => name.endsWith(' Field')) ? 1.5 : 1.3;
				}
			}
			category = stats.atk > stats.spa ? 'Physical' : 'Special';
		} else if (move.id === 'photongeyser' || move.id === 'lightthatburnsthesky' ||
			(move.id === 'terablast' && pokemon.terastallized) ||
			(move.id === 'terastarstorm' && pokemon.getSpeciesForme() === 'Terapagos-Stellar')) {
			const stats = this.calculateModifiedStats(pokemon, serverPokemon, true);
			if (stats.atk > stats.spa) category = 'Physical';
		}
		if (move.flags.bite && value.abilityModify(0, 'Spectral Jaws')) category = 'Special';

		// SSB
		if (this.battle.tier.includes('Super Staff Bros')) {
			if (allowTypeOverride && category !== "Status" && !move.isZ && !move.id.startsWith('hiddenpower')) {
				if (value.abilityModify(0, 'Acetosa')) moveType = 'Grass';
				if (value.abilityModify(0, 'I Can Hear The Heart Beating As One') && moveType === 'Normal') moveType = 'Fairy';
			}
			if (move.id === 'tsignore' || move.id === 'o') {
				const stats = this.calculateModifiedStats(pokemon, serverPokemon, true);
				if (stats.atk > stats.spa) category = 'Physical';
			}
			if (move.id === 'tsignore' && pokemon.getSpeciesForme().startsWith('Meloetta') &&
				pokemon.terastallized) {
				moveType = 'Stellar';
			}
			if (move.id === 'weatherball' && value.weatherModify(0)) {
				if (this.battle.weather === 'stormsurge' && !value.tryItem('Utility Umbrella')) moveType = 'Water';
				if (this.battle.weather === 'deserteddunes') moveType = 'Rock';
			}
			if (move.id === 'o' || move.id === 'worriednoises') {
				moveType = pokemonTypes[0];
			}
			if (move.id === 'dillydally') {
				moveType = pokemonTypes[pokemonTypes.length - 1];
			}
			if (move.id === 'magicalfocus') {
				if (this.battle.turn % 3 === 1) {
					moveType = 'Fire';
				} else if (this.battle.turn % 3 === 2) {
					moveType = 'Electric';
				} else {
					moveType = 'Ice';
				}
			}
			if (move.id === 'hydrostatics' && pokemon.terastallized) {
				moveType = 'Water';
			}
			if (move.id === 'asongoficeandfire' && pokemon.getSpeciesForme() === 'Volcarona') moveType = 'Ice';
			if (this.battle.abilityActive('dynamictyping')) {
				moveType = '???';
			}
			if (move.id === 'alting') {
				moveType = '???';
				if (pokemon.shiny) {
					category = 'Special';
				}
			}
		}
		if (value.rejuvTerrains) {
			if (move.id === 'hiddenpower') {
				moveType = this.battle.dex.moves.get(serverPokemon.moves.find(id => id.startsWith('hiddenpower')) || move.id).type;
			}
			if (!forMaxMove && move.id === 'rage' && (this.battle.hasPseudoWeather('Dimensional Field') || this.battle.hasPseudoWeather('Frozen Dimensional Field'))) {
				moveType = 'Dark';
			} else if (!forMaxMove && move.id === 'shoreup' &&
				(this.battle.hasPseudoWeather('Water Surface Field') || this.battle.hasPseudoWeather('Murkwater Surface Field'))) {
				moveType = 'Water';
			} else if (!forMaxMove && this.battle.hasPseudoWeather('Murkwater Surface Field') &&
				['mudbarrage', 'mudbomb', 'mudshot', 'mudslap', 'thousandwaves'].includes(move.id)) {
				moveType = 'Water';
			} else if (!forMaxMove && ['rockclimb', 'strength'].includes(move.id) && this.battle.hasPseudoWeather('Dragons Den Field')) {
				moveType = 'Rock';
			} else if (!forMaxMove && move.id === 'strength' && this.battle.hasPseudoWeather('Beach Field')) {
				moveType = 'Fighting';
			} else if (!forMaxMove && ['cut', 'sacredsword', 'secretsword', 'slash'].includes(move.id) &&
				this.battle.hasPseudoWeather('Fairy Tale Field')) {
				moveType = 'Steel';
			} else if (!forMaxMove && move.id === 'topsyturvy' && this.battle.hasPseudoWeather('Deep Earth Field')) {
				moveType = 'Ground';
				category = 'Physical';
			} else if (this.battle.hasPseudoWeather('Glitch Field')) {
				if (moveType === 'Fairy') moveType = '???';
				if (['photongeyser', 'lightthatburnsthesky', 'terablast', 'beasthunter'].includes(move.id) ||
					(move.id === 'multiattack' && value.tryAbility('Silvally Crest')) ||
					(move.id === 'terastarstorm' && pokemon.getSpeciesForme() === 'Terapagos-Stellar')) {
					if (!rejuv) {
						const stats = this.calculateModifiedStats(pokemon, serverPokemon);
						category = stats.atk > Math.max(stats.spa, stats.spd) ? 'Physical' : 'Special';
					}
				} else if (category !== 'Status' && !['shellsidearm', 'superumdmove', 'unleashedpower', 'blindingspeed'].includes(move.id)) {
					category = Dex.getGen3Category(moveType);
				}
			}
		}

		return [moveType, category];
	}
	static getTypeAbilityWeakness(attackType: Dex.TypeName, abilityid: ID, dex: ModdedDex = Dex, strict?: boolean) {
		if (attackType === 'Ground' && ['levitate', 'eelevate'].includes(abilityid)) return 0;
		if (dex.modid === 'gen9rejuvenation') {
			if (attackType === 'Ground' && ['solaridol', 'lunaridol', 'gravitycontrol'].includes(abilityid)) return 0;
			if (attackType === 'Rock' && abilityid === 'coalfurnace') return 0;
			if (attackType === 'Ghost' && abilityid === 'souleater') return 0;
		}
		if (attackType === 'Water' && abilityid === 'dryskin') return 0;
		if (attackType === 'Fire' && abilityid === 'flashfire') return 0;
		if (attackType === 'Electric' && abilityid === 'lightningrod' && dex.gen >= 5) return 0;
		if (attackType === 'Grass' && abilityid === 'sapsipper') return 0;
		if (attackType === 'Electric' && abilityid === 'motordrive') return 0;
		if (attackType === 'Water' && abilityid === 'stormdrain' && dex.gen >= 5) return 0;
		if (attackType === 'Electric' && abilityid === 'voltabsorb') return 0;
		if (attackType === 'Water' && abilityid === 'waterabsorb') return 0;
		if (attackType === 'Ground' && abilityid === 'eartheater') return 0;
		if (attackType === 'Fire' && abilityid === 'wellbakedbody') return 0;

		if (attackType === 'Fire' && abilityid === 'primordialsea' && !strict) return 0;
		if (attackType === 'Water' && abilityid === 'desolateland' && !strict) return 0;

		let factor = 1;
		if ((attackType === 'Fire' || attackType === 'Ice') && abilityid === 'thickfat') factor *= 0.5;
		if (attackType === 'Fire' && abilityid === 'waterbubble') factor *= 0.5;
		if (attackType === 'Fire' && abilityid === 'heatproof') factor *= 0.5;
		if (attackType === 'Ghost' && abilityid === 'purifyingsalt') factor *= 0.5;
		if (attackType === 'Fire' && abilityid === 'fluffy') factor *= 2;
		if ((attackType === 'Electric' || attackType === 'Rock' || attackType === 'Ice') && abilityid === 'deltastream') {
			factor *= 0.5;
		}
		return factor;
	}
	getMoveEffectiveness(
		source: Pokemon, move: Dex.Move, attackType: Dex.TypeName, category: Dex.CategoryName, target: Pokemon, value?: ModifiableValue
	): number | null {
		if (move.id === 'mirrorbeam' && value?.serverPokemon.mirrorBeamTypes && source.side.foe.active.length > 1) {
			attackType = this.getMoveType(move, value, false, target)[0];
		}
		if (([
			'adjacentAlly', 'adjacentAllyOrSelf', 'self', 'allySide', 'foeSide', 'all',
		] satisfies Dex.MoveTarget[] as Dex.MoveTarget[]).includes(move.target)) {
			return 1;
		}
		const hardcoreMode = this.battle.hardcoreMode;
		const field = this.battle.pseudoWeather.find(([name]) => name.endsWith(' Field'))?.[0];
		const inverse = this.battle.rules['Inverse Mod'] || field === 'Inverse Field';
		const targetItem = this.battle.hasPseudoWeather('Magic Room') || target.volatiles['embargo'] || target.effectiveAbility() === 'Klutz' ? '' : target.item;
		const targetTypes = target.getTypeList();
		const sourceAbility = source.effectiveAbility(value?.serverPokemon);
		// Mold Breaker doesn't ignore _everything_, but it sure ignores everything that affects effectiveness
		const targetAbility = hardcoreMode || [
			'Mold Breaker', 'Teravolt', 'Turboblaze',
		].includes(sourceAbility) ? '' : target.effectiveAbility();
		const dex = this.battle.dex;
		let priority = move.priority + (category === 'Status' && sourceAbility === 'Prankster' ? 1 : 0);
		if (value?.rejuvTerrains) {
			if (field === 'Deep Earth Field' && move.id === 'coreenforcer') priority--;
			if (field === 'Chess Board Field' && value.serverPokemon.chessPiece === 'king') priority++;
			if (sourceAbility === 'Gale Wings' && attackType === 'Flying' && (source.hp === source.maxhp || field === 'Sky Field' ||
				(this.battle.weather === 'deltastream' && ['Mountain Field', 'Snowy Mountain Field', 'Volcanic Top Field'].includes(field || '')))) priority++;
			if (sourceAbility === 'Triage' && move.flags.heal) priority += 3;
			if (move.id === 'quash' && (field === 'Dimensional Field' || field === 'Frozen Dimensional Field')) priority++;
		}

		if (hardcoreMode && (move.category === 'Status' || dex.gen < 7)) return null;
		if (move.id === 'struggle' && dex.gen > 1) return 1;

		let inflictsStatus = null;
		let inflictsEffect = null;
		if (category === 'Status') {
			if (['glare', 'stunspore', 'thunderwave'].includes(move.id)) inflictsStatus = 'par';
			if (['toxic', 'poisongas', 'poisonpowder'].includes(move.id)) inflictsStatus = 'psn';
			if ([
				'darkvoid', 'grasswhistle', 'hypnosis', 'lovelykiss', 'sing', 'sleeppowder', 'spore', 'yawn',
			].includes(move.id)) inflictsStatus = 'slp';
			if (move.id === 'willowisp') inflictsStatus = 'brn';
			if (move.id === 'chillingtouch') inflictsStatus = 'frb';
			if (['block', 'meanlook', 'spiderweb'].includes(move.id)) inflictsEffect = 'trapped';
			if (['confuseray', 'supersonic', 'sweetkiss', 'teeterdance'].includes(move.id)) inflictsEffect = 'confusion';
		}

		/** any factor that's "effectiveness-like" rather than literal type effectiveness */
		let otherFactor = BattleTooltips.getTypeAbilityWeakness(attackType, toID(targetAbility), dex, true);
		// Gen 3 type-immunity abilities don't affect status moves
		if (category === 'Status' && dex.gen <= 3) otherFactor = 1;


		const groundHit = field === 'Cave Field' || (field === 'Sky Field' && (move.id === 'bonemerang' || sourceAbility === 'Long Reach'));
		let factor = 1;
		if (!otherFactor && ['Levitate', 'Eelevate', 'Solar Idol', 'Lunar Idol', 'Gravity Control'].includes(targetAbility)) {
			otherFactor = 1;
			if (!groundHit && !target.isGrounded() && move.id !== 'thousandarrows' && !hardcoreMode) {
				factor = 0; // Levitate acts as a type-based immunity (doesn't affect most status moves)
			}
		}
		const fieldTypes: Dex.TypeName[] = [];
		if (category !== 'Status' && (this.battle.dex.modid === 'gen9rejuvenation' || this.battle.rules['Rejuv Terrains'])) {
			if (move.id === 'flyingpress') fieldTypes.push('Flying');
			if (this.battle.hasPseudoWeather('Electric Terrain') &&
				(['explosion', 'hurricane', 'muddywater', 'selfdestruct', 'smackdown', 'surf', 'thousandarrows'].includes(move.id) || (!field && move.id === 'hydrovortex'))) fieldTypes.push('Electric');
			if (field === 'Rocky Field' && ['bulldoze', 'earthquake', 'magnitude', 'rockclimb', 'strength'].includes(move.id)) fieldTypes.push('Rock');
			if (field === 'Corrosive Field' &&
				(attackType === 'Grass' || ['appleacid', 'mudbomb', 'muddywater', 'mudshot', 'mudslap', 'smackdown', 'thousandarrows', 'whirlpool'].includes(move.id))) fieldTypes.push('Poison');
			if (field === 'Corrosive Mist Field' &&
				((attackType === 'Flying' && category === 'Special') || ['appleacid', 'bubble', 'bubblebeam', 'energyball', 'mistyexplosion', 'sparklingaria'].includes(move.id))) fieldTypes.push('Poison');
			if (field === 'Frozen Dimensional Field' &&
				['bitterblade', 'bittermalice', 'darkpulse', 'hydropump', 'muddywater', 'nightslash', 'surf', 'waterpulse'].includes(move.id)) fieldTypes.push('Ice');
			if (field === 'Dark Crystal Cavern Field' && move.id === 'terastarstorm') fieldTypes.push('Dark');
			if (field === 'Crystal Cavern Field' && this.battle.fieldState.crystalType &&
				(attackType === 'Rock' || ['judgment', 'multiattack', 'prismaticlaser', 'rockclimb', 'strength', 'terablast', 'terastarstorm'].includes(move.id))) {
				fieldTypes.push(this.battle.fieldState.crystalType);
			}
			if (field === 'Short-Circuit Field' &&
				(['flashcannon', 'geargrind', 'gyroball', 'magnetbomb', 'muddywater', 'steelbeam', 'surf'].includes(move.id) || (attackType === 'Steel' && sourceAbility === 'Steelworker'))) fieldTypes.push('Electric');
			if (field === 'Murkwater Surface Field' && (attackType === 'Water' || ['appleacid', 'mudbarrage', 'mudbomb', 'mudshot', 'mudslap', 'smackdown', 'thousandwaves'].includes(move.id))) fieldTypes.push('Poison');
			if (field === 'Murkwater Surface Field' && move.id === 'sludgewave') fieldTypes.push('Water');
			if (field === 'Fairy Tale Field' && attackType === 'Fire') fieldTypes.push('Dragon');
			if (field === 'Corrupted Cave Field' && ['diamondstorm', 'rockslide', 'rocktomb', 'smackdown', 'stoneedge'].includes(move.id)) fieldTypes.push('Poison');
			if (field === 'Corrupted Cave Field' && ['gunkshot', 'sludgewave'].includes(move.id)) fieldTypes.push('Rock');
			if (field === 'City Field' && move.id === 'firstimpression') fieldTypes.push('Normal');
			if (field === 'Wasteland Field' && ['mudbomb', 'mudshot', 'mudslap'].includes(move.id)) fieldTypes.push('Poison');
			if (field === 'Beach Field' && move.id === 'strength') fieldTypes.push('Psychic');
			if (field === 'Volcanic Field' && ['clearsmog', 'rockslide', 'smackdown', 'smog', 'thousandarrows'].includes(move.id)) fieldTypes.push('Fire');
			if (field === 'Swamp Field' && ['smackdown', 'thousandarrows'].includes(move.id)) fieldTypes.push('Water');
			if (field === 'Chess Board Field' && ['ancientpower', 'barrage', 'continentalcrush', 'psychic', 'secretpower', 'shatteredpsyche', 'strength'].includes(move.id)) fieldTypes.push('Rock');
			if (['Icy Field', 'Snowy Mountain Field'].includes(field || '') && attackType === 'Rock') fieldTypes.push('Ice');
			if (field === 'Forest Field' && ['aircutter', 'airslash', 'breakingswipe', 'cut', 'furycutter', 'galestrike', 'psychocut', 'slash'].includes(move.id)) fieldTypes.push('Grass');
			if (field === 'Volcanic Top Field' && (attackType === 'Rock' || ['clearsmog', 'dig', 'dive', 'eggbomb', 'explosion', 'gust', 'icywind',
				'magnetbomb', 'ominouswind', 'precipiceblades', 'razorwind', 'seismictoss', 'selfdestruct', 'silverwind', 'smog', 'twister'].includes(move.id))) fieldTypes.push('Fire');
			if (field === 'Underwater Field' && (attackType === 'Ground' || ['dragondarts', 'gravapple'].includes(move.id))) fieldTypes.push('Water');
			if (field === 'Dragons Den Field' && ['rockclimb', 'smackdown', 'strength', 'thousandarrows'].includes(move.id)) fieldTypes.push('Fire');
			if (field === 'Starlight Arena Field' && (attackType === 'Dark' || ['solarbeam', 'solarblade'].includes(move.id))) fieldTypes.push('Fairy');
			if ((field === 'Starlight Arena Field' || field === 'New World Field') && move.id === 'doomdesire') fieldTypes.push('Fire');
			if (field === 'Haunted Field' && ['firespin', 'flameburst', 'flamecharge', 'inferno'].includes(move.id)) fieldTypes.push('Ghost');
			if (field === 'Sky Field' && ['dive', 'twister'].includes(move.id)) fieldTypes.push('Flying');
			if (field === 'Infernal Field' && ['Ground', 'Rock', 'Steel'].includes(attackType)) fieldTypes.push('Fire');
			if (field === 'Infernal Field' && ['aurasphere', 'frustration', 'spiritbreak'].includes(move.id)) fieldTypes.push('Dark');
			if (field === 'Back Alley Field' && move.id === 'firstimpression') fieldTypes.push('Dark');
			if (field === 'Underwater Field' && attackType === 'Fire') return 0;
			if (['Water Surface Field', 'Murkwater Surface Field'].includes(field || '') && attackType === 'Ground') return 0;
			if (field === 'Desert Field' && attackType === 'Water' && targetTypes.some(type => type === 'Water' || type === 'Grass') &&
				['sunnyday', 'desolateland'].includes(this.battle.weather) && target.item !== 'Utility Umbrella' &&
				!this.battle.abilityActive(['Cloud Nine', 'Air Lock'])) return 0;
			for (const type of fieldTypes) {
				if (type === 'Fire' && field === 'Infernal Field' && sourceAbility === 'Wildfire') continue;
				if (type === 'Fire' && field === 'Frozen Dimensional Field' && targetAbility === 'Flash Fire') continue;
				if (!BattleTooltips.getTypeAbilityWeakness(type, toID(targetAbility), dex, true)) return 0;
			}
			if (field === 'Frozen Dimensional Field' && targetAbility === 'Flash Fire') otherFactor = 1;
			if (attackType === 'Fire' || fieldTypes.includes('Fire')) {
				if (field === 'Infernal Field' && sourceAbility === 'Wildfire') {
					if (['Flash Fire', 'Well-Baked Body'].includes(targetAbility)) otherFactor = 1;
				} else {
					if (targetAbility === 'Magma Armor' && ['Dragons Den Field', 'Infernal Field', 'Volcanic Top Field'].includes(field || '')) return 0;
					if (targetItem === 'Druddigon Crest' && target.getSpecies().baseSpecies === 'Druddigon') return 0;
				}
			}
			if (targetAbility === 'Soul Eater' && ['Dimensional Field', 'Infernal Field'].includes(field || '') &&
				(attackType === 'Dark' || fieldTypes.includes('Dark'))) return 0;
			const species = target.getSpecies().id;
			const types = [attackType, ...fieldTypes];
			if (targetItem === 'Whiscash Crest' && species === 'whiscash' && types.includes('Grass')) return 0;
			if (targetItem === 'Skuntank Crest' && species === 'skuntank' && types.includes('Ground')) return 0;
			if (targetItem === 'Luxray Crest' && species === 'luxray' && types.includes('Psychic') && !inverse) return 0;
			if (!hardcoreMode && source !== target && field === 'Glitch Field' && target.getSpecies().baseSpecies === 'Genesect' &&
				!this.battle.hasPseudoWeather('Magic Room') && !target.volatiles['embargo'] && target.effectiveAbility() !== 'Klutz') {
				const drive = targetItem || (!target.volatiles['transform'] && !target.prevItem && target.getSpecies().requiredItems[0]);
				if (drive && types.includes(dex.items.get(drive).onDrive!)) return 0;
			}
			if (field === 'Frozen Dimensional Field' && targetItem === 'Never-Melt Ice' && attackType === 'Fire') otherFactor *= 0.66;
			const resist = targetItem === 'Luxray Crest' && species === 'luxray' ? 'Dark' :
				targetItem === 'Samurott Crest' && species === 'samurott' ? 'Fighting' :
				targetItem === 'Simisage Crest' && species === 'simisage' ? 'Fire' :
				targetItem === 'Simisear Crest' && species === 'simisear' ? 'Water' :
				targetItem === 'Simipour Crest' && species === 'simipour' ? 'Grass' : '';
			if (resist) {
				for (const type of types) {
					if (resist === 'Fire' && type === 'Ice' && field === 'Glitch Field') continue;
					if (resist === 'Water' && type === 'Water' && field === 'Underwater Field') continue;
					if (dex.types.get(resist).damageTaken?.[type] === (inverse ? Dex.WEAK : Dex.RESIST)) otherFactor *= 0.5;
				}
			}
		}
		for (const targetType of targetTypes) {
			const tType = dex.types.get(targetType);

			// special type immunities
			if (inflictsStatus && tType.damageTaken?.[(inflictsStatus || inflictsEffect) as 'trapped'] === Dex.IMMUNE) {
				if (!(inflictsStatus === 'psn' && sourceAbility === 'Corrosion')) {
					return 0;
				}
			}
			if (category === 'Status' && sourceAbility === 'Prankster' && tType.damageTaken?.['prankster'] === Dex.IMMUNE &&
				field !== 'Bewitched Woods Field' && field !== 'Glitch Field') {
				return 0;
			}
			if (move.flags['powder'] && targetItem === 'Safety Goggles') return 0;
			if (move.flags['powder'] && tType.damageTaken?.['powder'] === Dex.IMMUNE) otherFactor = 0;
			if (move.flags['powder'] && targetAbility === 'Overcoat' && dex.gen >= 6) otherFactor = 0;
			if ((move.flags['sound'] || (attackType === 'Grass' && sourceAbility === 'Jungle Beat')) && targetAbility === 'Soundproof') otherFactor = 0;
			if (move.flags['bullet'] && targetAbility === 'Bulletproof') otherFactor = 0;

			// regular type effectiveness
			let matchup = tType.damageTaken?.[attackType];
			if ((targetItem === 'Glaceon Crest' && target.getSpecies().id === 'glaceon' && ['Fighting', 'Rock'].includes(attackType)) ||
				(targetItem === 'Leafeon Crest' && target.getSpecies().id === 'leafeon' && ['Fire', 'Flying'].includes(attackType)) ||
				(targetItem === 'Soul Dew' && ['Latias', 'Latios'].includes(target.getSpecies().baseSpecies) &&
				['Dark', 'Ghost'].includes(attackType) && ['Dimensional Field', 'Frozen Dimensional Field', 'Infernal Field', 'Deux Finalis Field'].includes(field || ''))) {
				matchup = targetType === targetTypes[0] ? inverse ? Dex.WEAK : Dex.RESIST : Dex.REGULAR;
			}
			if (move.id === 'venamskiss' && targetType === 'Steel') matchup = field === 'Inverse Field' && inverse ? Dex.RESIST : Dex.WEAK;
			if (field === 'Blessed Field' && attackType === 'Normal' && ['Ghost', 'Dark'].includes(targetType)) matchup = Dex.WEAK;
			if (field === 'Haunted Field' && attackType === 'Ghost' && targetType === 'Normal') matchup = Dex.REGULAR;
			if ((field === 'Blessed Field' || field === 'Haunted Field') && move.id === 'spiritbreak' && targetType === 'Ghost') matchup = Dex.WEAK;
			if (field === 'Underwater Field' && attackType === 'Water' && targetType === 'Water') matchup = Dex.REGULAR;
			if (field === 'Fairy Tale Field' && attackType === 'Steel' && targetType === 'Dragon') matchup = Dex.WEAK;
			if (field === 'Infernal Field' && attackType === 'Fire' && targetType === 'Ghost') matchup = Dex.WEAK;
			if (field === 'Deep Earth Field' && attackType === 'Ground' && targetType === 'Ground') matchup = Dex.RESIST;
			if (field === 'Deux Finalis Field' && attackType === 'Ghost' && targetType === 'Rock') matchup = Dex.RESIST;
			if (field === 'Deux Finalis Field' && attackType === 'Fairy') matchup = Dex.REGULAR;
			if (groundHit && attackType === 'Ground' && targetType === 'Flying') matchup = Dex.REGULAR;
			if (field === 'Sky Field' && targetType === 'Flying' && (move.id === 'bonemerang' || sourceAbility === 'Long Reach')) matchup = Dex.WEAK;
			if (!field && value?.rejuvTerrains && this.battle.hasPseudoWeather('Electric Terrain') &&
				sourceAbility === 'Teravolt' && attackType === 'Electric' && targetType === 'Ground') matchup = Dex.REGULAR;
			if (field === 'Flower Garden Field' && targetType === 'Grass') {
				if (move.id === 'cut' && Number(this.battle.fieldState.growth) >= 2) matchup = Dex.WEAK;
				if (Number(this.battle.fieldState.growth) >= 4 && matchup === Dex.WEAK) matchup = Dex.REGULAR;
			}
			if ((field === 'Icy Field' || field === 'Snowy Mountain Field') && targetType === 'Ice' &&
				targetAbility === 'Ice Scales' && matchup === Dex.WEAK) matchup = Dex.REGULAR;
			if (field === 'Dragons Den Field' && matchup === Dex.WEAK &&
				((targetType === 'Dragon' && targetAbility === 'Multiscale') || (targetType === 'Steel' && targetAbility === 'Good as Gold'))) matchup = Dex.REGULAR;
			if (field === 'Bewitched Woods Field') {
				if (attackType === 'Fairy' && targetType === 'Steel') matchup = Dex.WEAK;
				if (attackType === 'Fairy' && targetType === 'Dark') matchup = Dex.REGULAR;
				if (attackType === 'Dark' && targetType === 'Fairy') matchup = Dex.REGULAR;
				if (attackType === 'Poison' && targetType === 'Grass') matchup = Dex.REGULAR;
				if (targetType === 'Fairy' && matchup === Dex.WEAK && (targetAbility === 'Pastel Veil' ||
					target.side.active.some(ally => ally !== target && ally?.effectiveAbility() === 'Pastel Veil'))) matchup = Dex.REGULAR;
			} else if (field === 'Glitch Field') {
				if (move.id === 'vorpalblade' && targetType === '???') matchup = Dex.WEAK;
				if (attackType === 'Ghost' && targetType === 'Psychic') return 0;
				if (attackType === 'Dragon') matchup = Dex.REGULAR;
				if (attackType === 'Bug' && targetType === 'Poison') matchup = Dex.WEAK;
				if (attackType === 'Poison' && targetType === 'Bug') matchup = Dex.WEAK;
				if (attackType === 'Ice' && targetType === 'Fire') matchup = Dex.REGULAR;
				if (['Ghost', 'Dark'].includes(attackType) && targetType === 'Steel') matchup = Dex.RESIST;
			}
			for (const type of fieldTypes) {
				let secondary = tType.damageTaken?.[type];
				if (field === 'Underwater Field' && type === 'Water' && targetType === 'Water') secondary = Dex.REGULAR;
				if (field === 'Infernal Field' && type === 'Fire' && targetType === 'Ghost') secondary = Dex.WEAK;
				if (field === 'Sky Field' && move.id === 'flyingpress' && secondary === Dex.RESIST) continue;
				if (field === 'Flower Garden Field' && targetType === 'Grass' && Number(this.battle.fieldState.growth) >= 4 && secondary === Dex.WEAK) continue;
				if (field === 'Dragons Den Field' && targetType === 'Steel' && targetAbility === 'Good as Gold' && secondary === Dex.WEAK) continue;
				if (secondary === Dex.WEAK) factor *= 2;
				if (secondary === Dex.RESIST) factor *= 0.5;
				if (secondary === Dex.IMMUNE && target.item !== 'Ring Target') {
					if (field === 'Haunted Field' && type === 'Ghost') continue;
					if (type === 'Normal' && (['Scrappy', "Mind's Eye"].includes(sourceAbility) || target.volatiles['foresight'] || target.volatiles['odorsleuth'])) continue;
					if (type === 'Psychic' && target.volatiles['miracleeye']) continue;
					if (!inverse) return 0;
					factor *= 0.5;
				}
			}
			if (matchup === Dex.IMMUNE) {
				if (target.item === 'Ring Target') continue;
				if (targetType === 'Ghost' && (sourceAbility === "Scrappy" || sourceAbility === "Mind's Eye")) continue;
				if (targetType === 'Ghost' && (target.volatiles['foresight'] || target.volatiles['odorsleuth'])) continue;
				if (targetType === 'Dark' && (target.volatiles['miracleeye'])) continue;
				if (targetType === 'Flying' && target.isGrounded()) continue;
				if (targetType === 'Flying' && move.id === 'thousandarrows' && !target.isGrounded()) {
					factor = 1;
					break;
				}
				// Inverse replaces immunities with weaknesses. This has to
				// be coded here, else it won't calculate secondary type's
				// effectiveness. It sets a resistance to be consistent with
				// the inversion done at the end.
				if (inverse) {
					factor *= 0.5;
				} else {
					factor = 0;
				}
			} else if (move.id === 'freezedry' && targetType === 'Water') {
				factor *= field === 'Inverse Field' && inverse ? 0.5 : 2;
			} else {
				factor *= [1, 2, 0.5, 0][matchup || 0] ?? 1;
			}
			if (move.id === 'sheercold' && targetType === 'Ice') otherFactor = 0;
		}

		if (targetItem === 'Torterra Crest' && target.getSpecies().id === 'torterra' && factor) factor = 1 / factor;
		if (field === 'Dragons Den Field' && targetItem === 'Amulet Coin' && inflictsStatus) return 0;

		if (category !== 'Status' && attackType === 'Ground' && move.id !== 'thousandarrows' && factor && field !== 'Cave Field' &&
			!target.isGrounded(undefined, !!inverse || groundHit) && !(value?.rejuvTerrains && ['Mold Breaker', 'Teravolt', 'Turboblaze'].includes(sourceAbility) &&
				['Levitate', 'Eelevate', 'Solar Idol', 'Lunar Idol', 'Gravity Control'].includes(target.effectiveAbility()))) otherFactor = 0;
		if (this.battle.hasPseudoWeather('Misty Terrain') && target.isGrounded() && inflictsStatus) {
			return 0;
		}
		if (this.battle.hasPseudoWeather('Psychic Terrain') && target.isGrounded() && priority > 0 &&
			!(field === 'Chess Board Field' && value?.serverPokemon.chessPiece === 'king')) {
			otherFactor = 0;
		}
		if (this.battle.weather === 'primordialsea' && attackType === 'Fire' && move.category !== 'Status') {
			otherFactor = 0;
		}
		if (this.battle.weather === 'desolateland' && attackType === 'Water' && move.category !== 'Status') {
			otherFactor = 0;
		}

		// status immunities
		if (target.status && inflictsStatus) {
			if (dex.gen === 1 && inflictsStatus === 'slp' && target.volatiles['mustrecharge']) {
				// unfortunately gen 1 can actually override status here
			} else {
				return 0;
			}
		}
		if (targetAbility === "Comatose" && inflictsStatus) return 0;
		if (targetAbility === 'World of Nightmares' && inflictsStatus === 'slp') return 0;
		if (targetAbility === "Purifying Salt" && inflictsStatus) return 0;
		if (targetAbility === "Shields Down" && target.speciesForme === 'Minior-Meteor' && inflictsStatus) return 0;
		if (targetAbility === 'Leaf Guard' && inflictsStatus && (['sunnyday', 'desolateland'].includes(this.battle.weather) ||
			(targetItem === 'Leafeon Crest' && target.getSpecies().id === 'leafeon') || field === 'Forest Field' ||
			(field === 'Flower Garden Field' && Number(this.battle.fieldState.growth) >= 2) ||
			(value?.rejuvTerrains && this.battle.hasPseudoWeather('Grassy Terrain')))) return 0;
		if (targetAbility === "Sweet Veil" && inflictsStatus === 'slp') return 0;
		if (value?.rejuvTerrains && inflictsStatus && (field === 'Bewitched Woods Field' || targetTypes.includes('Grass')) &&
			(targetAbility === 'Flower Veil' || target.side.active.some(ally => ally !== target && ally?.effectiveAbility() === 'Flower Veil'))) return 0;
		if (field !== 'Infernal Field' && targetAbility === "Pastel Veil" && inflictsStatus === 'psn') return 0;
		if (["Water Veil", "Water Bubble", "Thermal Exchange"].includes(targetAbility) && inflictsStatus === 'brn') return 0;

		if (targetAbility === 'Wonder Skin' && field === 'Rainbow Field' && category === 'Status' &&
			move.accuracy !== true && !['Hotshot', 'Defragment', 'No Guard'].includes(sourceAbility)) return 0;
		if (targetAbility === 'Wonder Guard' && factor < 2 && category !== 'Status') otherFactor = 0;
		if (targetAbility === "Good as Gold" && category === 'Status') return 0;
		if (targetAbility === "Own Tempo" && inflictsEffect === 'confusion') return 0;
		if (sourceAbility === 'Tinted Lens' && factor < 1) otherFactor *= 2;
		if ((targetAbility === 'Sturdy' || (targetAbility === 'Stalwart' && field === 'Colosseum Field')) && move.ohko) otherFactor = 0;
		if (targetAbility === 'Damp' && [
			'explosion', 'mindblown', 'mistyexplosion', 'selfdestruct',
		].includes(move.id)) otherFactor = 0;
		if (targetAbility === 'Aroma Veil' && [
			'disable', 'encore', 'healblock', 'taunt', 'torment', 'attract',
		].includes(move.id)) return 0;

		if (category === 'Status') {
			if (target.volatiles['substitute'] && !move.flags['bypasssub'] && sourceAbility !== 'Infiltrator') {
				if (dex.gen !== 1) return 0;
				if (inflictsStatus !== 'par' && inflictsStatus !== 'slp' && inflictsEffect !== 'confusion') return 0;
			}
			if (move.id === 'thunderwave') return factor * otherFactor === 0 ? 0 : null;
			return otherFactor === 0 ? 0 : null;
		}

		if (
			// static amount, OHKO
			move.damage || move.ohko ||
			// countering
			move.id === 'comeuppance' || move.id === 'counter' || move.id === 'mirrorcoat' || move.id === 'metalburst' ||
			// special
			move.id === 'endeavor' || move.id === 'bide' || move.id === 'ruination' || move.id === 'superfang' ||
			move.id === 'finalgambit' || move.id === 'guardianofalola' || move.id === 'naturesmadness' || move.id === 'psywave'
		) {
			if (hardcoreMode) return null;
			return factor * otherFactor === 0 ? 0 : 1;
		}
		if (field === 'Inverse Field' && inverse) return otherFactor / factor;
		if (hardcoreMode && dex.gen <= 9) {
			if (factor > 2) factor = 2;
			if (factor < 0.5) factor = 0.5;
			if (inverse && dex.gen >= 7) return 1 / factor;
			return factor;
		}
		if (hardcoreMode) {
			if (inverse && dex.gen >= 7) return 1 / factor;
			return factor;
		}

		// Inverse Mod reverses effectiveness
		if (inverse) {
			return 1 / (factor * otherFactor);
		}
		return factor * otherFactor;
	}
	getMoveTypeText(move: Dex.Move, value: ModifiableValue, forMaxMove?: boolean | Dex.Move) {
		const [moveType, category] = this.getMoveType(move, value, forMaxMove);
		const pokemon = value.pokemon;
		if (!pokemon) return [moveType, ''] as const;

		let foeActive = [...pokemon.side.foe.active].reverse();
		if (this.battle.gameType === 'freeforall') {
			foeActive = [...foeActive, ...pokemon.side.active].filter(active => active !== pokemon);
		}

		if (this.battle.hardcoreMode) {
			let tags = '';
			for (const possibleTarget of foeActive) {
				if (!possibleTarget) continue;
				const effectiveness = this.getMoveEffectiveness(pokemon, move, moveType, category, possibleTarget, forMaxMove ? undefined : value);

				if (effectiveness === null) {
					break;
				} if (effectiveness === 0) {
					tags += `\u00D7`;
				} else if (effectiveness < 0.5) {
					tags += `\u25BC`;
				} else if (effectiveness < 1) {
					tags += `\u25B3`;
				} else if (effectiveness > 2) {
					tags += `\u2605`;
				} else if (effectiveness > 1) {
					tags += `\u29BF`;
				} else {
					tags += `\u25CB`;
				}
			}

			return [moveType, tags] as const;
		}

		let tags = '\u00D7';
		for (const possibleTarget of foeActive) {
			if (!possibleTarget) continue;
			const effectiveness = this.getMoveEffectiveness(pokemon, move, moveType, category, possibleTarget, forMaxMove ? undefined : value);
			if (effectiveness !== 0) {
				tags = '';
				break;
			}
		}

		return [moveType, tags] as const;
	}

	getMoveAccuracy(move: Dex.Move, value: ModifiableValue, target?: Pokemon) {
		value.reset(move.accuracy === true ? 0 : move.accuracy, true);

		let pokemon = value.pokemon;
		// Sure-hit accuracy
		if (value.rejuvTerrains && move.id === 'skydrop' && !pokemon.movestatuses['skydrop']) {
			value.set(0, 'First turn');
			return value;
		}
		if (move.id === 'toxic' && this.battle.gen >= 6 && this.pokemonHasType(pokemon, 'Poison')) {
			value.set(0, "Poison type");
			return value;
		}
		if (move.id === 'blizzard' && this.battle.gen >= 4) {
			value.weatherModify(0, 'Hail');
			value.weatherModify(0, 'Snowscape');
		}
		if (['hurricane', 'thunder', 'bleakwindstorm', 'wildboltstorm', 'sandsearstorm'].includes(move.id)) {
			value.weatherModify(0, 'Rain Dance');
			value.weatherModify(0, 'Primordial Sea');
		}
		value.abilityModify(0, 'No Guard');
		if (value.rejuvTerrains) {
			value.abilityModify(0, 'Hotshot');
			value.abilityModify(0, 'Defragment');
			const ability = !this.battle.hardcoreMode && target?.effectiveAbility();
			if (ability === 'Hotshot' || ability === 'No Guard') value.set(0, ability);
		}
		if (!value.value) return value;

		// OHKO moves don't use standard accuracy / evasion modifiers
		if (move.ohko) {
			if (this.battle.gen === 1) {
				value.set(value.value, `fails if target's Speed is higher`);
				return value;
			}
			if (move.id === 'sheercold' && this.battle.gen >= 7 && !this.pokemonHasType(pokemon, 'Ice')) {
				value.set(20, 'not Ice-type');
			}
			if (target) {
				if (pokemon.level < target.level) {
					value.reset(0);
					value.set(0, "FAILS: target's level is higher");
				} else if (pokemon.level > target.level) {
					value.set(value.value + pokemon.level - target.level, "+1% per level above target");
				}
			} else {
				if (pokemon.level < 100) value.set(value.value, "fails if target's level is higher");
				if (pokemon.level > 1) value.set(value.value, "+1% per level above target");
			}
			return value;
		}

		// Accuracy modifiers start

		if (value.rejuvTerrains && this.battle.hasPseudoWeather('Beach Field') &&
			['Inner Focus', 'Own Tempo', 'Pure Power', 'Sand Veil', 'Stalwart', 'Steadfast'].includes(pokemon.effectiveAbility(value.serverPokemon)) &&
			!['As One (Glastrier)', 'As One (Spectrier)', 'Unnerve'].includes(target?.effectiveAbility() || '')) {
			if (move.id === 'focusblast') value.set(90, 'Beach Field');
			if (move.category === 'Status' && value.value > 50 && target?.effectiveAbility() === 'Wonder Skin') value.set(50, 'Wonder Skin');
			return value;
		}
		let accuracyModifiers = [];
		if (this.battle.hasPseudoWeather('Gravity')) {
			accuracyModifiers.push(6840);
			value.modify(5 / 3, "Gravity");
		}

		for (const active of pokemon.side.active) {
			if (!active || active.fainted) continue;
			const ability = this.getAllyAbility(active);
			if (ability === 'Victory Star') {
				accuracyModifiers.push(4506);
				value.modify(1.1, "Victory Star");
			}
		}

		if (value.tryAbility('Hustle') && move.category === 'Physical') {
			const hustle = value.rejuvTerrains && (this.battle.hasPseudoWeather('Back Alley Field') || this.battle.hasPseudoWeather('City Field')) ? 2 / 3 : 0.8;
			accuracyModifiers.push(Math.round(hustle * 4096));
			value.abilityModify(hustle, "Hustle");
		} else if (value.tryAbility('Compound Eyes')) {
			accuracyModifiers.push(5325);
			value.abilityModify(1.3, "Compound Eyes");
		} else if (value.tryAbility('Precision')) {
			accuracyModifiers.push(5325);
			value.abilityModify(1.3, "Precision");
		} else if (value.tryAbility('Tormented') && move.category === 'Special') {
			accuracyModifiers.push(3277);
			value.abilityModify(0.8, "Tormented");
		}

		if (value.tryItem('Wide Lens')) {
			accuracyModifiers.push(4505);
			value.itemModify(1.1, "Wide Lens");
		}

		// SSB
		if (this.battle.tier.includes('Super Staff Bros')) {
			if (move.id === 'alting' && pokemon.shiny) {
				value.set(100);
			}
			if (move.flags['wind'] && this.battle.weather === 'stormsurge') {
				value.weatherModify(0, 'Storm Surge');
			}
			if (value.tryAbility('Misspelled') && move.category === 'Special') {
				accuracyModifiers.push(3277);
				value.abilityModify(0.8, "Misspelled");
			}
			if (value.tryAbility('Hydrostatic Positivity') && ['Electric', 'Water'].includes(move.type)) {
				accuracyModifiers.push(5325);
				value.abilityModify(1.3, "Hydrostatic Positivity");
			}
			if (value.tryAbility('Hardcore Hustle')) {
				for (let i = 1; i <= 5 && i <= pokemon.side.faintCounter; i++) {
					if (pokemon.volatiles[`fallen${i}`]) {
						value.abilityModify([1, 0.95, 0.90, 0.85, 0.80, 0.75][i], "Hardcore Hustle");
					}
				}
			}
			if (value.tryAbility('See No Evil, Hear No Evil, Speak No Evil') &&
				pokemon.getSpeciesForme().includes('Wellspring')) {
				value.abilityModify(0, 'See No Evil, Hear No Evil, Speak No Evil');
			}
			value.abilityModify(0, 'Sure Hit Sorcery');
			value.abilityModify(0, 'Eyes of Eternity');
			if (!value.value) return value;
		}

		
		if ((value.tryItem('Hypno Crest') && pokemon.getSpecies(value.serverPokemon).id === 'hypno') ||
			(value.tryItem('Stantler Crest') && ['stantler', 'wyrdeer'].includes(pokemon.getSpecies(value.serverPokemon).id))) {
			accuracyModifiers.push(6144);
			value.itemModify(1.5);
		}

		value.set(move.accuracy as number);
		if (value.rejuvTerrains) {
			const field = this.battle.pseudoWeather.find(([name]) => name.endsWith(' Field'))?.[0] || '';
			if ((field === 'Back Alley Field' || field === 'City Field') && ['poisongas', 'smog'].includes(move.id)) value.set(0, 'Field Modifier');
			if ((field === 'Beach Field') && move.id === 'focusblast') value.set(90, 'Field Modifier');
			if ((field === 'Bewitched Woods Field') && ['grasswhistle', 'poisonpowder', 'sleeppowder', 'stunspore'].includes(move.id)) value.set(85, 'Field Modifier');
			if ((field === 'Big Top Arena Field' || field === 'Concert Venue Field') && move.id === 'sing') value.set(100, 'Field Modifier');
			if ((field === 'Corrosive Field') && ['poisonpowder', 'sleeppowder', 'stunspore', 'toxic'].includes(move.id)) value.set(100, 'Field Modifier');
			if ((field === 'Corrosive Mist Field') && move.id === 'toxic') value.set(100, 'Field Modifier');
			if ((field === 'Dark Crystal Cavern Field' || field === 'Frozen Dimensional Field' || field === 'New World Field') && move.id === 'darkvoid') value.set(100, 'Field Modifier');
			if (field === 'Deux Finalis Field' && ['darkvoid', 'diamondstorm', 'nightdaze', 'ruination', 'scaleshot'].includes(move.id)) value.set(100, 'Field Modifier');
			if ((field === 'Dimensional Field') && ['darkpulse', 'nightdaze', 'darkvoid'].includes(move.id)) value.set(0, 'Field Modifier');
			if ((field === 'Dragons Den Field') && move.id === 'dragonrush') value.set(100, 'Field Modifier');
			if ((field === 'Flower Garden Field') && ['poisonpowder', 'sleeppowder', 'stunspore'].includes(move.id) && (Number(this.battle.fieldState.growth) || 0) >= 3) value.set(85, 'Field Modifier');
			if ((field === 'Glitch Field') && move.id === 'blizzard') value.set(90, 'Field Modifier');
			if ((!field && this.battle.hasPseudoWeather('Grassy Terrain')) && move.id === 'grasswhistle') value.set(80, 'Field Modifier');
			if ((field === 'Haunted Field') && ['hypnosis', 'willowisp'].includes(move.id)) value.set(90, 'Field Modifier');
			if ((field === 'Infernal Field') && ['darkvoid', 'inferno', 'willowisp'].includes(move.id)) value.set(0, 'Field Modifier');
			if ((field === 'Mirror Arena Field') && move.id === 'mirrorshot') value.set(0, 'Field Modifier');
			if ((!field && this.battle.hasPseudoWeather('Misty Terrain')) && move.id === 'sweetkiss') value.set(100, 'Field Modifier');
			if ((field === 'Mountain Field' || field === 'Snowy Mountain Field' || field === 'Volcanic Top Field') && move.id === 'thunder') value.set(0, 'Field Modifier');
			if ((!field && this.battle.hasPseudoWeather('Psychic Terrain')) && move.id === 'hypnosis') value.set(90, 'Field Modifier');
			if ((field === 'Short-Circuit Field') && move.id === 'zapcannon') value.set(80, 'Field Modifier');
			if ((field === 'Sky Field') && ['hurricane', 'thunder'].includes(move.id)) value.set(0, 'Field Modifier');
			if ((field === 'Swamp Field') && ['poisonpowder', 'sleeppowder', 'stunspore'].includes(move.id)) value.set(100, 'Field Modifier');
			if ((field === 'Volcanic Field') && move.id === 'willowisp') value.set(100, 'Field Modifier');
			if (field === 'Underwater Field' && move.type === 'Electric') value.set(0, field);
			if (field === 'Fairy Tale Field' && value.tryAbility('Fairy Aura')) value.set(0, field);
			if (field === 'Deux Finalis Field' && value.tryAbility('Dark Aura')) value.set(0, field);
			if (field === 'Rocky Field' && value.tryAbility('Long Reach')) accuracyModifiers.push(3686);
			if (field === 'Mirror Arena Field' && ['aurorabeam', 'signalbeam', 'flashcannon', 'lusterpurge', 'doomdesire', 'dazzlinggleam', 'technoblast', 'prismaticlaser', 'photongeyser'].includes(move.id)) value.set(0, field);
			if (!value.value) return value;
			if (!this.battle.hardcoreMode && target && !['Mold Breaker', 'Teravolt', 'Turboblaze'].includes(pokemon.effectiveAbility(value.serverPokemon))) {
				const ability = target.effectiveAbility();
				if (ability === 'Wonder Skin' && field === 'Rainbow Field' && move.category === 'Status') {
					value.reset(0);
					value.comment.push('0% (Wonder Skin)');
					return value;
				}
				if (move.category === 'Status' && value.value > 50 && (ability === 'Wonder Skin' || (ability === 'Magician' && !field && this.battle.hasPseudoWeather('Psychic Terrain')))) {
					value.set(50, ability);
				}
				if ((ability === 'Sand Veil' && (['Desert Field', 'Beach Field'].includes(field) || value.tryWeather('Sandstorm'))) ||
					(ability === 'Snow Cloak' && (['Icy Field', 'Snowy Mountain Field', 'Frozen Dimensional Field'].includes(field) ||
						value.tryWeather('Hail') || value.tryWeather('Snowscape') || (target.item === 'Glaceon Crest' &&
						target.getSpecies().id === 'glaceon' && !target.volatiles['embargo'] && !this.battle.hasPseudoWeather('Magic Room'))))) {
					accuracyModifiers.push(3277);
					value.comment.push(` (0.8&times; from ${ability})`);
				}
			}
		}

		// Chaining modifiers
		let chain = 4096;
		for (const mod of accuracyModifiers) {
			if (mod !== 4096) {
				chain = (chain * mod + 2048) >> 12;
			}
		}

		if (move.id === 'hurricane' || move.id === 'thunder') {
			if (value.tryAbility('Mega Sol')) value.set(50, 'Mega Sol');
			if (value.tryWeather('Sunny Day')) value.set(50, 'Sunny Day');
			if (value.tryWeather('Desolate Land')) value.set(50, 'Desolate Land');
		}

		// Chained modifiers round down on 0.5
		let accuracyAfterChain = (value.value * chain) / 4096;
		accuracyAfterChain = accuracyAfterChain % 1 > 0.5 ? Math.ceil(accuracyAfterChain) : Math.floor(accuracyAfterChain);
		value.set(accuracyAfterChain);

		// Unlike for Atk, Def, etc. accuracy and evasion boosts are applied after modifiers
		if (pokemon?.boosts.accuracy) {
			if (pokemon.boosts.accuracy > 0) {
				value.set(Math.floor(value.value * (pokemon.boosts.accuracy + 3) / 3));
			} else {
				value.set(Math.floor(value.value * 3 / (3 - pokemon.boosts.accuracy)));
			}
		}

		// 1/256 glitch
		if (this.battle.gen === 1 && !toID(this.battle.tier).includes('stadium')) {
			value.set((Math.floor(value.value * 255 / 100) / 256) * 100);
		}
		return value;
	}

	// Gets the proper current base power for moves which have a variable base power.
	// Takes into account the target for some moves.
	// If it is unsure of the actual base power, it gives an estimate.
	getMoveBasePower(move: Dex.Move, moveType: Dex.TypeName, value: ModifiableValue, target: Pokemon | null = null): ModifiableValue {
		const pokemon = value.pokemon;
		const serverPokemon = value.serverPokemon;
		const rejuv = this.battle.dex.modid === 'gen9rejuvenation';
		const invulnerable = ['fly', 'bounce', 'dive', 'dig', 'phantomforce', 'shadowforce', 'skydrop'];
		const semiInvulnerable = value.rejuvTerrains && invulnerable.some(id => pokemon.volatiles[id]);
		const targetSemiInvulnerable = value.rejuvTerrains && target && invulnerable.some(id => target.volatiles[id]);
		const field = value.rejuvTerrains ? this.battle.pseudoWeather.find(([name]) => name.endsWith(' Field'))?.[0] || '' : '';
		const terrain = value.rejuvTerrains ? this.battle.pseudoWeather.find(([name]) => name.endsWith(' Terrain'))?.[0] || '' : '';
		if (rejuv && moveType === 'Grass' && value.tryAbility('Jungle Beat')) move = {...move, flags: {...move.flags, sound: 1}};
		if (move.id === 'terrainpulse' && moveType === '???' && field === 'New World Field') {
			let min = Infinity;
			let max = 0;
			for (const type of Dex.types.all()) {
				if (['???', 'Shadow', 'Stellar'].includes(type.name) || !this.battle.dex.types.get(type.name).exists) continue;
				const power = this.getMoveBasePower(move, type.name as Dex.TypeName, value, target);
				min = Math.min(min, power.value);
				max = Math.max(max, power.maxValue || power.value);
			}
			if (max) {
				value.reset();
				value.setRange(min, max > min ? max : 0, 'Random Terrain Pulse type');
				return value;
			}
		}
		const poisonField = [
			'Corrosive Mist Field', 'Murkwater Surface Field', 'Corrosive Field', 'Wasteland Field',
		].includes(field);
		const heldItem = this.battle.dex.items.get(serverPokemon.item);

		// apply modifiers for moves that depend on the actual stats
		const modifiedStats = this.calculateModifiedStats(pokemon, serverPokemon);

		value.reset(move.basePower);
		if (rejuv && move.id === 'bunrakubeatdown') {
			if (target && value.tryAbility('World of Nightmares')) {
				value.set(move.basePower + 15 * target.side.pokemon.filter(p => p.fainted).length, 'World of Nightmares');
			} else {
				value.set(move.basePower + 10 * Math.min(6, pokemon.side.pokemon.filter(p => p.fainted).length));
			}
		}
		if (rejuv || field || terrain) {
			if (move.id.startsWith('hiddenpower')) move = {...move, id: toID('hiddenpower')};
			if (move.id.startsWith('return') || move.id.startsWith('frustration')) {
				const id = move.id.startsWith('return') ? 'return' : 'frustration';
				value.set(this.battle.dex.moves.get(serverPokemon.moves.find(m => m.startsWith(id)) || move.id).basePower);
				move = {...move, id: toID(id)};
			}
			if (move.id === 'beatup') {
				const powers = (this.battle.myPokemon || [serverPokemon]).filter(ally => ally === serverPokemon || (!ally.fainted && !ally.status))
					.map(ally => 5 + Math.floor(this.battle.dex.species.get(ally.speciesForme).baseStats.atk / 10));
				if (powers.length) value.setRange(Math.min(...powers), powers.length > 1 ? Math.max(...powers) : 0, 'per hit');
			}
			if (move.id === 'payback') value.setRange(move.basePower, move.basePower * 2, 'Doubles if the target has moved');
			if (move.id === 'assurance') value.setRange(move.basePower, move.basePower * 2, 'Doubles if the target took damage this turn');
			if (['avalanche', 'deluge', 'revenge'].includes(move.id)) {
				value.setRange(move.basePower, move.basePower * 2, 'Doubles if the target damaged the user this turn');
			}
			if (move.id === 'ficklebeam') value.setRange(move.basePower, move.basePower * 2, '30% chance to double');
			if (move.id === 'present') value.setRange(40, 120, 'May heal the target instead');
			if (['pikapapow', 'veeveevolley'].includes(move.id)) value.set(Math.max(1, Math.floor((serverPokemon.happiness ?? 255) * 2 / 5)));
			if (serverPokemon.furyCutter && ['furycutter', 'stackingshot'].includes(move.id)) {
				value.set(Math.min(160, move.basePower * serverPokemon.furyCutter * 2));
			}
			if (['solarbeam', 'solarblade'].includes(move.id) && value.tryWeather() &&
				(['Sandstorm', 'Hail', 'Snowscape'].includes(value.weatherName) ||
					(['Rain Dance', 'Primordial Sea'].includes(value.weatherName) && !value.tryItem('Utility Umbrella')))) {
				value.modify(0.5, value.weatherName);
			}
			if (move.id === 'gravapple' && this.battle.hasPseudoWeather('Gravity')) value.modify(1.5, 'Gravity');
		}

		if (move.id === 'acrobatics') {
			if (!serverPokemon.item || field === 'Big Top Arena Field') {
				value.modify(2, move.name);
			}
		}
		let variableBPCap = ['crushgrip', 'wringout'].includes(move.id) ? 120 : move.id === 'hardpress' ? 100 : undefined;
		if (variableBPCap && target) {
			value.set(
				Math.floor(
					Math.floor((variableBPCap * (100 * Math.floor(target.hp * 4096 / target.maxhp)) + 2048 - 1) / 4096) / 100
				) || 1,
				'approximate'
			);
		}
		if (move.id === 'terablast' && pokemon.terastallized === 'Stellar') {
			value.set(100, 'Tera Stellar boost');
		}
		if (move.id === 'eruption' || move.id === 'waterspout' || move.id === 'dragonenergy' || move.id === 'bloomsday') {
			value.set(Math.floor(150 * pokemon.hp / pokemon.maxhp) || 1);
		}
		if (move.id === 'flail' || move.id === 'reversal') {
			let multiplier;
			let ratios;
			if (this.battle.gen > 4) {
				multiplier = 48;
				ratios = [2, 5, 10, 17, 33];
			} else {
				multiplier = 64;
				ratios = [2, 6, 13, 22, 43];
			}
			let ratio = pokemon.hp * multiplier / pokemon.maxhp;
			let basePower;
			if (ratio < ratios[0]) basePower = 200;
			else if (ratio < ratios[1]) basePower = 150;
			else if (ratio < ratios[2]) basePower = 100;
			else if (ratio < ratios[3]) basePower = 80;
			else if (ratio < ratios[4]) basePower = 40;
			else basePower = 20;
			value.set(basePower);
		}
		if (['hex', 'irritation', 'ravage', 'infernalparade'].includes(move.id) && (
			target?.status || target?.effectiveAbility() === 'Comatose' ||
			(move.id === 'infernalparade' ? field === 'Haunted Field' : field === 'Infernal Field')
		)) {
			value.modify(2, move.name + ' + status');
		}
		if (move.id === 'vengefulpulse' && !['', 'slp'].includes(pokemon.status)) {
			value.modify(1.5, move.name + ' + status');
		}
		if (move.id === 'lastrespects') {
			value.set(Math.min(50 + 50 * pokemon.side.faintCounter));
		}
		if (move.id === 'punishment' && target) {
			let boostCount = 0;
			for (const boost of Object.values(target.boosts)) {
				if (boost > 0) boostCount += boost;
			}
			value.set(Math.min(60 + 20 * boostCount, 200));
		}
		if (move.id === 'smellingsalts' && target) {
			if (target.status === 'par') {
				value.modify(2, 'Smelling Salts + Paralysis');
			}
		}
		if (['storedpower', 'powertrip'].includes(move.id) && target) {
			let boostCount = 0;
			for (const boost of Object.values(pokemon.boosts)) {
				if (boost > 0) boostCount += boost;
			}
			const perBoost = move.id === 'powertrip' && field === 'Frozen Dimensional Field' ? 40 : 20;
			value.set(perBoost * (boostCount + 1));
		}
		if (move.id === 'trumpcard') {
			const pp = this.ppUsed(move, pokemon);
			const ppLeft = 5 - (typeof pp === 'number' ? pp : pp[1]);
			let basePower = 40;
			if (ppLeft === 1) basePower = 200;
			else if (ppLeft === 2) basePower = 80;
			else if (ppLeft === 3) basePower = 60;
			else if (ppLeft === 4) basePower = 50;
			value.set(basePower);
		}
		if (move.id === 'magnitude') {
			value.setRange(10, 150);
		}
		if (['wakeupslap', 'wakeupshock'].includes(move.id) && target) {
			if (target.status === 'slp' || target.effectiveAbility() === 'Comatose') {
				value.modify(2, move.name + ' + Sleep');
			}
		}
		if (move.id === 'weatherball') {
			if (rejuv || field === 'Rainbow Field') {
				const wetOrSunny = ['Sunny Day', 'Desolate Land', 'Rain Dance', 'Primordial Sea'].includes(value.weatherName);
				const weather = value.tryWeather() && !(wetOrSunny && value.tryItem('Utility Umbrella')) ? toID(value.weatherName) : '';
				if (rejuv && weather && (wetOrSunny || ['sandstorm', 'hail', 'snow', 'snowscape', 'shadowsky'].includes(weather) ||
					(weather === 'deltastream' && field === 'Sky Field'))) {
					value.modify(2, value.weatherName);
				} else if ((!weather || weather === 'deltastream') && field === 'Rainbow Field') {
					value.modify(2, field);
				}
			}
			if (!rejuv && !value.abilityModify(2, "Mega Sol") && this.battle.weather !== 'deltastream') {
				switch (this.battle.weather) {
				case 'sunnyday':
				case 'desolateland':
				case 'raindance':
				case 'primordialsea':
				case 'stormsurge':
					if (value.tryItem('Utility Umbrella')) break;
					value.weatherModify(2);
					break;
				default:
					value.weatherModify(2);
					break;
				}
			}
		}
		if (move.id === 'mistbarrage' && this.battle.hasPseudoWeather('Misty Terrain') && heldItem.id !== 'fieldcleats') {
			value.modify(1.5, 'Misty Terrain');
		}
		if (move.id === 'terrainpulse' && (value.rejuvTerrains ? field || terrain : pokemon.isGrounded(serverPokemon) &&
			this.battle.pseudoWeather.some(([name]) => name.endsWith(' Terrain')))) {
			value.modify(2, 'Terrain Pulse boost');
		}
		if (
			move.id === 'watershuriken' && [pokemon.getSpeciesForme(), pokemon.fusion].includes('Greninja-Ash') && pokemon.ability === 'Battle Bond'
		) {
			value.set(20, 'Battle Bond');
		}
		// Moves that check opponent speed
		if (['electroball', 'gyroball'].includes(move.id) && target) {
			let { min: minSpe, max: maxSpe } = this.getSpeedRange(target);
			if (rejuv) {
				const stage = target.boosts.spe || 0;
				const boost = stage >= 0 ? (2 + stage) / 2 : 2 / (2 - stage);
				let modifier = target.side.sideConditions['tailwind'] ? 2 : 1;
				if (target.side.sideConditions['grasspledge']) modifier /= 4;
				if (target.status === 'par' && target.effectiveAbility() !== 'Quick Feet') modifier /= 2;
				if (field === 'New World Field' && target.isGrounded()) modifier *= 0.75;
				if (!this.pokemonHasType(target, 'Water')) {
					if (field === 'Underwater Field' && !['Eelevate', 'Steelworker', 'Swift Swim'].includes(target.effectiveAbility())) modifier /= 2;
					if (['Water Surface Field', 'Murkwater Surface Field'].includes(field) && target.isGrounded() &&
						!['Surge Surfer', 'Swift Swim'].includes(target.effectiveAbility())) modifier *= 0.75;
				}
				minSpe = Math.max(1, Math.floor(Math.floor(minSpe * boost) * modifier));
				maxSpe = Math.max(1, Math.floor(Math.floor(maxSpe * boost) * modifier));
			}
			if (move.id === 'gyroball') {
				const min = Math.min(150, Math.floor(25 * minSpe / modifiedStats.spe) || 1);
				const max = Math.min(150, Math.floor(25 * maxSpe / modifiedStats.spe) || 1);
				value.setRange(min, max);
			} else {
				const minRatio = modifiedStats.spe / maxSpe;
				const maxRatio = modifiedStats.spe / minSpe;
				const min = minRatio >= 4 ? 150 : minRatio >= 3 ? 120 : minRatio >= 2 ? 80 : minRatio >= 1 ? 60 : 40;
				const max = maxRatio >= 4 ? 150 : maxRatio >= 3 ? 120 : maxRatio >= 2 ? 80 : maxRatio >= 1 ? 60 : 40;
				value.setRange(min, max);
			}
		}
		// Moves which have base power changed due to items
		if (serverPokemon.item) {
			if (move.id === 'fling' && heldItem.fling) {
				if (!rejuv && !field) value.itemModify(heldItem.fling.basePower);
				else if (value.tryItem(heldItem.name)) {
					const species = pokemon.getSpecies(serverPokemon);
					if (rejuv && (heldItem.megaStone?.[species.name] || (heldItem.onDrive && species.baseSpecies === 'Genesect') ||
						(heldItem.onMemory && species.baseSpecies === 'Silvally') || (heldItem.onPlate && species.baseSpecies === 'Arceus'))) {
						value.set(0, 'Cannot fling ' + heldItem.name);
					} else {
						value.set(heldItem.fling.basePower, heldItem.name);
					}
				}
			}
			if (move.id === 'naturalgift' && heldItem.naturalGift) {
				if (!rejuv && !field) value.itemModify(heldItem.naturalGift.basePower);
				else if (value.tryItem(heldItem.name)) value.set(heldItem.naturalGift.basePower, heldItem.name);
			}
			if (move.id === 'deserttempest' && heldItem.id === 'smoothrock') {
				value.itemModify(1.2, 'Smooth Rock');
			}
		}
		// Moves which have base power changed according to weight
		if ((['lowkick', 'grassknot', 'heavyslam', 'heatcrash'].includes(move.id) || (field === 'Deep Earth Field' && move.id === 'topsyturvy')) && this.battle.gen > 2) {
			let isGKLK = ['lowkick', 'grassknot', 'topsyturvy'].includes(move.id);
			if (target) {
				let targetWeight = target.getWeightKg();
				let pokemonWeight = pokemon.getWeightKg(serverPokemon);
				let basePower;
				if (isGKLK) {
					if (field === 'Deep Earth Field') targetWeight *= 2;
					basePower = 20;
					if (targetWeight >= 200) basePower = 120;
					else if (targetWeight >= 100) basePower = 100;
					else if (targetWeight >= 50) basePower = 80;
					else if (targetWeight >= 25) basePower = 60;
					else if (targetWeight >= 10) basePower = 40;
				} else if (field === 'Deep Earth Field') {
					const ratio = Math.floor(pokemonWeight / targetWeight) * 2;
					basePower = ratio >= 5 ? 120 : ratio >= 4 ? 100 : ratio >= 2 ? 60 : 40;
				} else {
					basePower = 40;
					if (pokemonWeight >= targetWeight * 5) basePower = 120;
					else if (pokemonWeight >= targetWeight * 4) basePower = 100;
					else if (pokemonWeight >= targetWeight * 3) basePower = 80;
					else if (pokemonWeight >= targetWeight * 2) basePower = 60;
				}
				if (target.volatiles['dynamax']) {
					value.set(0, 'blocked by target\'s Dynamax');
				} else {
					value.set(basePower);
				}
			} else {
				value.setRange(isGKLK ? 20 : 40, 120);
			}
		}
		if (rejuv && move.id === 'feverpitch') value.setRange(40, 130);
		if (rejuv || field || terrain) {
			if (move.id === 'spitup') {
				if (pokemon.volatiles['stockpile3']) value.set(300);
				else if (pokemon.volatiles['stockpile2']) value.set(200);
				else if (pokemon.volatiles['stockpile1']) value.set(100);
			}
			if (move.id === 'rage' && ['Frozen Dimensional Field', 'Dimensional Field'].includes(field)) value.set(60);
			if (this.battle.hasPseudoWeather('Deep Earth Field')) {
				if (variableBPCap) value.set(variableBPCap, 'Deep Earth Field');
				if (move.id === 'gyroball') value.set(150, 'Deep Earth Field');
			}
			if (this.battle.hasPseudoWeather('Concert Venue Field')) {
				const hype = Number(this.battle.fieldState.hype) || 0;
				if (hype === 0 || hype === 3) {
					if (move.id === 'magnitude') value.set(hype === 3 ? 150 : 10, field);
					if (move.id === 'feverpitch') value.set(hype === 3 ? 130 : 40, field);
				}
				if (hype === 3) {
					let bp = 0;
					if (move.id === 'spitup') bp = 300;
					if (['trumpcard', 'reversal', 'flail'].includes(move.id)) bp = 200;
					if (['electroball', 'gyroball', 'dragonenergy', 'eruption', 'waterspout'].includes(move.id)) bp = 150;
					if (['heatcrash', 'heavyslam', 'grassknot', 'lowkick', 'crushgrip', 'wringout'].includes(move.id)) bp = 120;
					if (move.id === 'hardpress') bp = 100;
					if (['pikapapow', 'veeveevolley', 'return', 'frustration'].includes(move.id)) bp = 102;
					if (move.id === 'fling' && value.value && heldItem.fling) bp = 130;
					if (move.id === 'naturalgift' && value.value && heldItem.naturalGift) bp = 100;
					if (bp) value.set(bp, field);
				}
			}
		}
		// Base power based on times hit
		if (move.id === 'ragefist') {
			value.set(Math.min(350, 50 + 50 * pokemon.timesAttacked),
				pokemon.timesAttacked > 0 ?
					`Hit ${pokemon.timesAttacked} time${pokemon.timesAttacked > 1 ? 's' : ''}` :
					undefined);
		}
		const luvdiscCrest = rejuv && heldItem.id === 'luvdisccrest' && pokemon.getSpecies(serverPokemon).id === 'luvdisc' &&
			value.tryItem('Luvdisc Crest');
		if (luvdiscCrest && (value.value || (move.basePowerCallback && !value.comment.length)) && !move.damage && !move.ohko) {
			const multihit = Array.isArray(move.multihit);
			const reason = multihit ? 'Luvdisc Crest, per hit, 5 hits' : 'Luvdisc Crest';
			value.reset();
			if (serverPokemon.happiness === undefined) {
				value.setRange(1, multihit ? 50 : 250, reason + ', based on friendship');
			} else {
				const power = Math.min(serverPokemon.happiness, 250);
				value.set(Math.max(1, multihit ? Math.floor(power / 5) : power), reason);
			}
		}
		if (move.id === 'brine' && target && target.hp * 2 <= target.maxhp) {
			value.modify(2, 'Brine + target below half HP');
		}
		if (move.id === 'facade' && !['', 'slp', 'frz'].includes(pokemon.status)) {
			value.modify(2, 'Facade + status');
		}
		if (['venoshock', 'barbbarrage'].includes(move.id) && target && (['psn', 'tox'].includes(target.status) || poisonField)) {
			value.modify(2, move.name + ' + Poison');
		}
		if (move.id === 'hydrosteam') value.weatherModify(1.5, 'Sunny Day');
		if (move.id === 'psyblade' && this.battle.hasPseudoWeather('Electric Terrain') && heldItem.id !== 'fieldcleats') {
			value.modify(1.5, 'Electric Terrain');
		}
		if (!value.value) return value;

		// Other ability boosts
		if (field !== 'Frozen Dimensional Field' && move.category === 'Special' &&
			(pokemon.status === 'brn' || field === 'Infernal Field' || field === 'Volcanic Field')) {
			value.abilityModify(1.5, "Flare Boost");
		}
		if (move.flags['punch']) {
			value.abilityModify(1.2, 'Iron Fist');
		}
		if (move.flags['pulse']) {
			value.abilityModify(1.5, "Mega Launcher");
		}
		if (move.flags['bite']) {
			value.abilityModify(1.5, "Strong Jaw");
		}
		if (move.flags['bullet']) {
			value.abilityModify(1.5, "Cannon Fire");
		}
		if (move.flags['wind']) {
			value.abilityModify(1.3, "Wind Fury");
		}
		const species = pokemon.getSpecies(serverPokemon);
		if (heldItem.id === 'cinccinocrest' && species.id === 'cinccino' && !move.multihit && !move.isZ && !move.ohko &&
			!move.flags.charge && !['finalgambit', 'explosion', 'selfdestruct', 'rollout', 'iceball', 'uproar', 'fling', 'endeavor', 'beatup'].includes(move.id) &&
			!(move.target === 'allAdjacent' && pokemon.side.active.some(ally => ally && ally !== pokemon && !ally.fainted)) &&
			!(['allAdjacent', 'allAdjacentFoes'].includes(move.target) && pokemon.side.foe.active.filter(foe => foe && !foe.fainted).length > 1)) {
			value.itemModify(0.4, 'Cinccino Crest');
		}
		if (rejuv && pokemon.turnstatuses['helpinghand']) value.modify(1.5, 'Helping Hand');
		const technicianLimit = ['Factory Field', 'Concert Venue Field'].includes(field) ? 80 : 60;
		if (heldItem.id === 'dusknoircrest' && species.id === 'dusknoir' && value.value <= technicianLimit) value.itemModify(1.5);
		if (value.value <= technicianLimit) {
			value.abilityModify(1.5, "Technician");
		}
		if (move.category === 'Physical' && (['psn', 'tox'].includes(pokemon.status) ||
			(poisonField && (field === 'Corrosive Mist Field' || pokemon.isGrounded(serverPokemon))))) {
			value.abilityModify(field === 'Corrupted Cave Field' ? 2 : 1.5, 'Toxic Boost');
		}
		if (['Rock', 'Ground', 'Steel'].includes(moveType) && this.battle.weather === 'sandstorm') {
			if (value.tryAbility("Sand Force")) value.weatherModify(1.3, "Sandstorm", "Sand Force");
		} else if (['Rock', 'Ground', 'Steel'].includes(moveType) && ['Desert Field', 'Beach Field'].includes(field)) {
			value.abilityModify(1.3, 'Sand Force');
		}
		if (move.secondaries) {
			value.abilityModify(1.3, "Sheer Force");
		}
		if (move.flags['contact'] || (rejuv && move.category === 'Physical' && ['shellsidearm', 'superumdmove'].includes(move.id))) {
			value.abilityModify(1.3, "Tough Claws");
		}
		if (move.flags['sound']) {
			const boosted = ['Big Top Arena Field', 'Cave Field', 'Concert Venue Field'].includes(field);
			value.abilityModify(boosted ? 1.5 : 1.3, 'Punk Rock');
			value.abilityModify(boosted || field === 'Forest Field' ? 1.5 : 1.3, 'Jungle Beat');
		}
		if (move.flags['slicing']) {
			value.abilityModify(1.5, "Sharpness");
		}
		for (let i = 1; i <= 5 && i <= pokemon.side.faintCounter; i++) {
			if (pokemon.volatiles[`fallen${i}`]) {
				value.abilityModify(1 + 0.1 * i, "Supreme Overlord");
			}
		}
		if (target) {
			if (["MF", "FM"].includes(pokemon.gender + target.gender)) {
				value.abilityModify(0.75, "Rivalry");
			} else if (["MM", "FF"].includes(pokemon.gender + target.gender)) {
				value.abilityModify(1.25, "Rivalry");
			}
		}
		const noTypeOverride = [
			'judgment', 'multiattack', 'naturalgift', 'revelationdance', 'struggle', 'technoblast', 'terrainpulse', 'weatherball',
		];
		const fieldGalvanize = terrain === 'Electric Terrain' || ['Factory Field', 'Short-Circuit Field'].includes(field);
		const allowTypeOverride = !noTypeOverride.includes(move.id) && (move.id !== 'terablast' || !pokemon.terastallized);
		if (
			move.category !== 'Status' && allowTypeOverride && !move.isZ && !move.isMax &&
			!move.id.startsWith('hiddenpower')
		) {
			if (move.type === 'Normal') {
				const boost = this.battle.gen > 6 ? 1.2 : 1.3;
				value.abilityModify(['Sky Field', 'Mountain Field', 'Snowy Mountain Field'].includes(field) ? 1.5 : boost, 'Aerilate');
				value.abilityModify(field === 'Dragons Den Field' ? 1.5 : 1.2, 'Dragonize');
				value.abilityModify(field === 'Short-Circuit Field' ? 2 : fieldGalvanize ? 1.5 : 1.2, 'Galvanize');
				value.abilityModify(terrain === 'Misty Terrain' ? 1.5 : boost, 'Pixilate');
				const iceField = ['Icy Field', 'Frozen Dimensional Field', 'Snowy Mountain Field'].includes(field);
				value.abilityModify(iceField ? 1.5 : boost, 'Refrigerate');
				value.abilityModify(this.battle.gen > 6 ? 1.2 : 1.3, "Intoxicate");
				value.abilityModify(this.battle.gen > 6 ? 1.2 : 1.3, "Atomizate");
				value.abilityModify(this.battle.gen > 6 ? 1.2 : 1.3, "Energizate");
				value.abilityModify(this.battle.gen > 6 ? 1.2 : 1.3, "Transmutate");
				value.abilityModify(this.battle.gen > 6 ? 1.2 : 1.3, "Dark Matter");
				if (this.battle.dex.modid === 'gen9soulstones') value.abilityModify(1.2, "Illuminate");
			}
			if (move.type === 'Rock') {
				value.abilityModify(this.battle.gen > 6 ? 1.2 : 1.3, "Foundry");
			}
			if (move.type === 'Light') {
				value.abilityModify(this.battle.gen > 6 ? 1.2 : 1.3, "Black Light");
			}
			if (move.type === 'Dark') {
				value.abilityModify(this.battle.gen > 6 ? 1.2 : 1.3, "Whiteout");
			}
			if (this.battle.gen > 6) {
				value.abilityModify(1.2, "Normalize");
			}
		}
		if (move.flags['sound']) {
			value.abilityModify(1.25, "Amplifier");
			value.abilityModify(1.3, "Sound Boost");
		}
		if (move.recoil || move.hasCrashDamage) {
			value.abilityModify(1.2, 'Reckless');
		}
		if (move.flags.bite) {
			value.abilityModify(1.3, "Spectral Jaws");
		}
		let curMonth = (new Date()).getMonth();
		if ([10, 11, 0, 1].includes(curMonth)) {
			value.abilityModify(1.4, "Winter Joy");
		} else if ([4, 5, 6, 7].includes(curMonth)) {
			value.abilityModify(0.7, "Winter Joy");
		}
		if (move.priority > 0 || (move.id === 'grassyglide' && (this.battle.hasPseudoWeather('Grassy Terrain')))) {
			value.abilityModify(1.5, 'Acceleration');
		}
		if (move.flags['wind']) {
			value.abilityModify(1.2, "Windy Spirit");
		}
		if (move.flags['charge']) {
			value.abilityModify(1.5, "Hidden Ambush");
		}
		if (move.flags['bullet']) {
			value.abilityModify(1.5, "Cannoneer");
		}
		if (move.category === 'Physical' && move.basePower && pokemon.strangeAnatomyTurns) {
			if (value.tryAbility("Strange Anatomy")) value.set(Math.max(move.basePower - (5 * pokemon.strangeAnatomyTurns), 1), `${5 * pokemon.strangeAnatomyTurns} BP lost from Strange Anatomy`);
		}
		if (pokemon.side.sideConditions['scatteredcoins']) {
			value.abilityModify(1.3, 'Money Equals Power');
		}
		if (pokemon.volatiles[move.category.toLowerCase()]) {
			value.abilityModify(1.3, "Dual Mastery");
		}

		if (this.battle.dex.modid === 'gen9soulstones') {
			if (move.id === 'magnitude') value.set(pokemon.level, 'BP equal to level');
			if (move.secondaries) {
				for (const secondary of move.secondaries) {
					if (secondary.chance) value.abilityModify(1 - secondary.chance / 100, "Serene Grace");
				}
			}
		}

		if (move.category !== 'Status') {
			let auraBoosted = '';
			let auraBroken = false;
			for (const ally of pokemon.side.active) {
				if (!ally || ally.fainted) continue;
				let allyAbility = this.getAllyAbility(ally);
				if (rejuv && !this.battle.hasPseudoWeather('Magic Room') && !ally.volatiles['embargo'] && allyAbility !== 'Klutz') {
					const item = ally === pokemon ? heldItem.name : ally.item;
					if (item === 'Flygon Crest' && ally.getSpecies().id === 'flygon' && move.flags.sound) value.modify(1.5, item);
					if (item === 'Plusle Crest' && ally.getSpecies().id === 'plusle' && move.category === 'Physical') value.modify(1.33, item);
					if (item === 'Golden Apple' && ally.getSpecies().id === 'pangoro' && moveType === 'Dark') auraBoosted = item;
				}
				if (moveType === 'Fairy' && allyAbility === 'Fairy Aura') {
					auraBoosted = 'Fairy Aura';
				} else if (moveType === 'Dark' && allyAbility === 'Dark Aura') {
					auraBoosted = 'Dark Aura';
				} else if (moveType === 'Light' && allyAbility === 'Light Aura') {
					auraBoosted = 'Light Aura';
				} else if (allyAbility === 'Aura Break') {
					auraBroken = true;
				} else if (allyAbility === 'Battery' && ally !== pokemon && move.category === 'Special') {
					value.modify(!field && terrain === 'Electric Terrain' ? 1.5 : 1.3, 'Battery');
				} else if (allyAbility === 'Power Spot' && ally !== pokemon) {
				value.modify(['Haunted Field', 'Bewitched Woods Field', 'Blessed Field', 'Deep Earth Field', 'Deux Finalis Field'].includes(field) ||
					(!field && terrain === 'Psychic Terrain') ? 1.5 : 1.3, 'Power Spot');
				} else if (allyAbility === 'Steely Spirit' && moveType === 'Steel') {
					value.modify(field === 'Fairy Tale Field' ? 2 : 1.5, 'Steely Spirit');
			} else if (allyAbility === 'Victory Star' && ['Starlight Arena Field', 'New World Field'].includes(field)) {
				value.modify(1.5, 'Victory Star');
				}
			}
			for (const foe of pokemon.side.foe.active) {
				if (!foe || foe.fainted) continue;
				if (foe.item === 'Golden Apple' && foe.getSpecies().id === 'pangoro' && moveType === 'Dark' &&
					!this.battle.hasPseudoWeather('Magic Room') && !foe.volatiles['embargo'] && foe.effectiveAbility() !== 'Klutz') auraBoosted = foe.item;
				if (foe.ability === 'Fairy Aura' && moveType === 'Fairy') {
					auraBoosted = 'Fairy Aura';
				} else if (foe.ability === 'Dark Aura' && moveType === 'Dark') {
					auraBoosted = 'Dark Aura';
				} else if (foe.ability === 'Light Aura' && moveType === 'Light') {
					auraBoosted = 'Light Aura';
				} else if (foe.ability === 'Aura Break') {
					auraBroken = true;
				}
			}
			if (auraBoosted) {
				if (auraBroken) {
					value.modify(0.75, auraBoosted + ' + Aura Break');
				} else {
					value.modify(1.33, auraBoosted);
				}
			}
		}

		// Terrain
		const beforeTerrain = value.value;
		if (value.rejuvTerrains) {
			const grounded = pokemon.isGrounded(serverPokemon);
			const targetGrounded = target?.isGrounded() ?? true;
			if (terrain === 'Electric Terrain') {
				if (!field && move.id === 'tectonicrage') value.modify(1.3, terrain);
				if (moveType === 'Electric' && (grounded || pokemon.volatiles['magnetrise']) && !semiInvulnerable) {
					if (field === 'Factory Field') value.modify(1.5 / 1.2, terrain);
					else if (field === 'Murkwater Surface Field' && targetGrounded) value.modify(1.5 / 1.3, terrain);
					else if (!['Short-Circuit Field', 'Underwater Field'].includes(field) && !(field === 'Water Surface Field' && targetGrounded)) value.modify(field ? 1.3 : 1.5, terrain);
				}
				if (['explosion', 'hurricane', 'muddywater', 'selfdestruct', 'smackdown', 'surf', 'thousandarrows', 'wildboltstorm'].includes(move.id) ||
					(!field && move.id === 'hydrovortex')) value.modify(1.5, terrain);
				if (move.id === 'magnetbomb') value.modify(2, terrain);
			} else if (terrain === 'Grassy Terrain') {
				if (moveType === 'Grass' && grounded) {
					if (field === 'Corrupted Cave Field') value.modify(1.5 / 1.2, terrain);
					else if (field === 'Swamp Field' || Number(this.battle.fieldState.growth) === 3) value.modify(1.5 / 1.3, terrain);
					else if (Number(this.battle.fieldState.growth) === 2) value.modify(1.5 / 1.1, terrain);
					else if (!['Forest Field', 'Bewitched Woods Field'].includes(field) && !(Number(this.battle.fieldState.growth) >= 4)) {
						value.modify(field ? 1.3 : 1.5, terrain);
					}
				}
				if (!field && moveType === 'Fire' && targetGrounded) value.modify(1.5, terrain);
				if (['fairywind', 'gust', 'icywind', 'ominouswind', 'razorwind', 'silverwind', 'twister'].includes(move.id) ||
					(!field && move.id === 'grassknot')) value.modify(1.5, terrain);
				if (!field && (['muddywater', 'surf'].includes(move.id) ||
					(['earthquake', 'bulldoze', 'magnitude'].includes(move.id) && targetGrounded && !targetSemiInvulnerable))) value.modify(0.5, terrain);
				if (!field && (['aciddownpour', 'sludgewave'].includes(move.id) ||
					(move.id === 'surf' && (Number(this.battle.fieldState.terrainFlooding) || 0) >= 2) ||
					(move.id === 'muddywater' && (Number(this.battle.fieldState.terrainFlooding) || 0) >= 1))) value.modify(1.3, terrain);
			} else if (terrain === 'Misty Terrain') {
				if (!field && moveType === 'Dragon') value.modify(0.5, terrain);
				if (moveType === 'Fairy') {
					if (field === 'Starlight Arena Field' && (!value.tryWeather() || this.battle.weather === 'deltastream')) value.modify(1.5 / 1.3, terrain);
					else if (!['Fairy Tale Field', 'Bewitched Woods Field'].includes(field) &&
						!(move.category === 'Special' && ['Blessed Field', 'Deux Finalis Field'].includes(field))) {
						value.modify(field ? 1.3 : 1.5, terrain);
					}
				}
				if (['aurasphere', 'clearsmog', 'doomdesire', 'hydrosteam', 'icywind', 'magicalleaf', 'mistball', 'moongeistbeam',
					'mysticalfire', 'silverwind', 'smog', 'springtidestorm', 'steameruption', 'strangesteam'].includes(move.id)) value.modify(1.5, terrain);
				if (!field && ['clearsmog', 'smog'].includes(move.id) && this.battle.fieldState.corrosion) value.modify(1.3, terrain);
				if (!field && ['darkpulse', 'nightdaze', 'shadowball'].includes(move.id)) value.modify(0.5, terrain);
				if (!field && ['bleakwindstorm', 'gust', 'hurricane', 'razorwind', 'supersonicskystrike', 'twister', 'aciddownpour'].includes(move.id)) value.modify(1.3, terrain);
			} else if (terrain === 'Psychic Terrain') {
				if (moveType === 'Psychic' && (grounded || value.tryAbility('Solar Idol') || value.tryAbility('Lunar Idol')) && !semiInvulnerable) {
					if (['Blessed Field', 'Glitch Field'].includes(field)) value.modify(1.5 / 1.2, terrain);
					else if (field === 'Deep Earth Field') value.modify(1.5 / 1.3, terrain);
					else if (field !== 'Starlight Arena Field' || (value.tryWeather() && this.battle.weather !== 'deltastream')) {
						value.modify(field ? 1.3 : 1.5, terrain);
					}
				}
				if (['aurasphere', 'focusblast', 'hex', 'hiddenpower', 'magicalleaf', 'mindblown', 'moonblast', 'mysticalfire', 'secretpower'].includes(move.id)) value.modify(1.5, terrain);
			}
		} else if ((this.battle.hasPseudoWeather('Electric Terrain') && moveType === 'Electric') ||
			(this.battle.hasPseudoWeather('Grassy Terrain') && moveType === 'Grass') ||
			(this.battle.hasPseudoWeather('Psychic Terrain') && moveType === 'Psychic')) {
			if (pokemon.isGrounded(serverPokemon) && heldItem.id != 'fieldcleats') {
				value.modify((this.battle.gen > 7 || this.battle.dex.modid === 'gen9soulstones') ? 1.3 : 1.5, 'Terrain boost');
			}
		} else if (this.battle.hasPseudoWeather('Misty Terrain') && moveType === 'Dragon' && move.id !== 'mistbarrage' && heldItem.id !== 'fieldcleats') {
			if (target ? target.isGrounded() : true) {
				value.modify(0.5, 'Misty Terrain + grounded target');
			}
		} else if (
			this.battle.hasPseudoWeather('Grassy Terrain') && ['earthquake', 'bulldoze', 'magnitude', 'terraforce', 'anvilsmash', 'webwrecker'].includes(move.id) && heldItem.id !== 'fieldcleats'
		) {
			if (target ? target.isGrounded() : true) {
				value.modify(0.5, 'Grassy Terrain + grounded target');
			}
		}
		if (
			move.id === 'expandingforce' &&
			this.battle.hasPseudoWeather('Psychic Terrain') &&
			pokemon.isGrounded(serverPokemon) && heldItem.id !== 'fieldcleats'
		) {
			value.modify(this.battle.dex.modid === 'gen9soulstones' ? 1.3 : 1.5, 'Expanding Force + Psychic Terrain boost');
		}
		if (move.id === 'mistyexplosion' && this.battle.hasPseudoWeather('Misty Terrain') && heldItem.id !== 'fieldcleats' && (!value.rejuvTerrains || pokemon.isGrounded(serverPokemon))) {
			value.modify(1.5, 'Misty Explosion + Misty Terrain boost');
		}
		if (move.id === 'risingvoltage' && !luvdiscCrest && this.battle.hasPseudoWeather('Electric Terrain') && target?.isGrounded()) {
			value.modify(this.battle.dex.modid === 'gen9soulstones' ? 1.6 : 2, 'Rising Voltage + Electric Terrain boost');
		}

		const afterTerrain = value.value;

		// Item
		value = this.getItemBoost(move, value, moveType);

		if (!rejuv && !field && !terrain) {
			if (
				pokemon.terastallized && (pokemon.terastallized === move.type || pokemon.terastallized === 'Stellar') &&
				value.value > 0 && value.value < 60 && move.priority <= 0 && !move.multihit && !(
					(move.basePower === 0 || move.basePower === 150) && move.basePowerCallback
				)
			) {
				value.set(60, 'Tera type BP minimum');
			}

			if (this.battle.gen > 2 && serverPokemon.status === 'brn' && move.id !== 'facade' && move.category === 'Physical') {
				if (!value.tryAbility("Guts")) value.modify(0.5, 'Burn');
			}
			if (this.battle.gen > 2 && serverPokemon.status === 'frb' && move.id !== 'facade' && move.category === 'Special') {
				if (!value.tryAbility("Attunement")) value.modify(0.5, 'Frostbite');
			}
		}

		if (
			move.id === 'steelroller' &&
			!(value.rejuvTerrains && this.battle.hasPseudoWeather('Rainbow Terrain')) &&
			!this.battle.hasPseudoWeather('Electric Terrain') &&
			!this.battle.hasPseudoWeather('Grassy Terrain') &&
			!this.battle.hasPseudoWeather('Misty Terrain') &&
			!this.battle.hasPseudoWeather('Psychic Terrain')
		) {
			value.set(0, 'no Terrain');
		}

		// SSB
		if (this.battle.tier.includes('Super Staff Bros')) {
			if (move.id === 'bodycount') {
				value.set(50 + 50 * pokemon.side.faintCounter,
					pokemon.side.faintCounter > 0 ?
						`${pokemon.side.faintCounter} teammate${pokemon.side.faintCounter > 1 ? 's' : ''} KOed` :
						undefined);
			}
			// Base power based on times hit
			if (move.id === 'vengefulmood') {
				value.set(Math.min(140, 60 + 20 * pokemon.timesAttacked),
					pokemon.timesAttacked > 0 ?
						`Hit ${pokemon.timesAttacked} time${pokemon.timesAttacked > 1 ? 's' : ''}` :
						undefined);
			}
			if (move.id === 'alting' && pokemon.shiny) {
				value.set(69, 'Shiny');
			}
			if (move.id === 'darkmooncackle') {
				let boostCount = 0;
				for (const boost of Object.values(pokemon.boosts)) {
					if (boost > 0) boostCount += boost;
				}
				value.set(30 + 20 * boostCount);
			}
			if (move.id === 'buildingcharacter' && target?.terastallized) {
				value.modify(2, 'Terastallized target');
			}
			if (move.id === 'mysticalbonfire' && target?.status) {
				value.modify(1.5, 'Mystical Bonfire + status');
			}
			if (move.id === 'adaptivebeam' && target && Object.values(target.boosts).some(x => x > 0)) {
				value.set(0, "Target has more boosts");
			}
			if (value.value <= 60) {
				value.abilityModify(1.5, "Confirmed Town");
			}
			if (move.category !== 'Status' && allowTypeOverride && !move.isZ &&
				!move.isMax && !move.id.startsWith('hiddenpower')) {
				if (moveType === 'Normal') {
					value.abilityModify(this.battle.gen > 6 ? 1.2 : 1.3, "I Can Hear The Heart Beating As One");
				}
				value.abilityModify(this.battle.gen > 6 ? 1.2 : 1.3, "Acetosa");
			}
			if (move.flags['punch']) {
				value.abilityModify(1.5, "Harambe Hit");
			}
			if (move.flags['slicing']) {
				value.abilityModify(1.5, "I Can Hear The Heart Beating As One");
			}
			if (move.priority > 0) {
				value.abilityModify(2, "Full Bloom");
			}
			if (move.recoil || move.hasCrashDamage) {
				value.abilityModify(1.2, 'Hogwash');
				if (pokemon.name === "Billo") {
					value.modify(1.2);
				}
			}
			if (target?.gender === "M" && pokemon.getSpeciesForme().includes("Hearthflame")) {
				value.abilityModify(1.3, 'See No Evil, Hear No Evil, Speak No Evil');
			}
			for (let i = 1; i <= 5 && i <= pokemon.side.faintCounter; i++) {
				if (pokemon.volatiles[`fallen${i}`]) {
					value.abilityModify([1, 1.15, 1.3, 1.45, 1.6, 1.75][i], "Hardcore Hustle");
				}
			}
			let timeDilationBPMod = 1 + (0.1 * Math.floor(this.battle.turn / 10));
			if (timeDilationBPMod > 2) timeDilationBPMod = 2;
			value.abilityModify(timeDilationBPMod, "Time Dilation");

			for (let i = 1; i <= 5 && i <= pokemon.side.faintCounter; i++) {
				if (pokemon.volatiles[`fallen${i}`]) {
					value.abilityModify(1 + 0.05 * i, "The Eminence in the Shadow");
				}
			}
		}

		if (heldItem.id === 'aevianampharoscrest' && species.id === 'ampharosaevian' && serverPokemon.moves[0] === move.id) {
			value.itemModify(pokemon.getTypeList(serverPokemon).includes(moveType) ? 1.2 : 1.5);
		}
		if (heldItem.id === 'claydolcrest' && species.id === 'claydol' &&
			(move.id.includes('beam') || ['flashcannon', 'fleurcannon', 'dynamaxcannon'].includes(move.id))) value.itemModify(1.5);
		if (heldItem.id === 'druddigoncrest' && species.id === 'druddigon' && ['Dragon', 'Fire'].includes(moveType)) value.itemModify(1.3);
		if (heldItem.id === 'fearowcrest' && species.id === 'fearow') {
			const stabbing = ['hornattack', 'furyattack', 'poisonsting', 'twineedle', 'pinmissile', 'peck', 'drillpeck', 'megahorn', 'poisonjab', 'needlearm', 'pluck', 'drillrun', 'hornleech', 'fellstinger', 'smartstrike', 'branchpoke', 'falsesurrender', 'glaciallance', 'gildedarrow', 'gildedhelix', 'quicksilverspear']
			if (stabbing.includes(move.id)) value.itemModify(1.5);
		}
		if (heldItem.id === 'feraligatrcrest' && species.id === 'feraligatr' && move.flags.bite) value.itemModify(1.5);
		if (heldItem.id === 'spiritombcrest' && species.id === 'spiritomb') value.itemModify(1 + 0.2 * pokemon.side.faintCounter);
		if (heldItem.id === 'enteicrest' && species.id === 'entei') value.itemModify(1 + Math.max(300, Math.min(500, serverPokemon.maxhp)) / 1000);
		if (heldItem.id === 'sevipercrest' && species.id === 'seviper' && target) value.itemModify(1 + Math.floor(50 * target.hp / target.maxhp) / 100);
		if (move.type === 'Normal' && !['terrainpulse', 'weatherball', 'naturalgift', 'judgment', 'technoblast', 'multiattack', 'revelationdance'].includes(move.id) &&
			!(move.id === 'terablast' && pokemon.terastallized) && ((heldItem.id === 'luxraycrest' && species.id === 'luxray' && moveType === 'Electric') ||
			(heldItem.id === 'sawsbuckcrest' && species.baseSpecies === 'Sawsbuck' && moveType !== 'Normal'))) value.itemModify(1.2);
		if (((heldItem.id === 'boltundcrest' && species.id === 'boltund' && move.flags.bite) ||
			(heldItem.id === 'crabominablecrest' && species.id === 'crabominable')) && value.tryItem(heldItem.name)) {
			value.setRange(value.value, (value.maxValue || value.value) * 1.5, heldItem.name + (species.id === 'boltund' ? ' if moving first' : ' if hit first'));
		}
		// Rejuvenation
		if (rejuv) {

			// Rejuv moves
			if (target && target.hp <= target.maxhp / 2) value.abilityModify(2, 'Execution');
			if (moveType === 'Ice') value.abilityModify(1.5, 'Lunar Idol');
			if (moveType === 'Fire') {
				value.abilityModify(1.5, 'Solar Idol');
				if (pokemon.volatiles['coalfurnace']) value.abilityModify(1.5, 'Coal Furnace');
			}
			if (move.flags.bullet) value.abilityModify(1.3, 'True Shot');
			if (['electroball', 'highjumpkick', 'jumpkick', 'rollingkick', 'doublekick', 'triplekick', 'lowkick', 'blazekick',
				'shadowball', 'energyball', 'bulletseed', 'mudshot', 'iceball', 'megakick', 'weatherball', 'barrage', 'gunkshot',
				'mistball', 'rockblast', 'mirrorshot', 'gyroball', 'anchorshot', 'pollenpuff', 'tropkick', 'snipeshot', 'tarshot',
				'pyroball', 'scaleshot', 'thunderouskick', 'axekick', 'alphashot', 'stackingshot'].includes(move.id)) value.abilityModify(1.3, 'Hotshot');
			if (value.tryAbility('Inexorable')) value.setRange(value.value, (value.maxValue || value.value) * 1.3, 'Inexorable if moving first');
			if (value.tryAbility('Analytic')) value.setRange(value.value, (value.maxValue || value.value) * 1.3, 'Analytic if moving last');
			if (value.tryAbility('Wildfire') && (target?.status === 'brn' || field === 'Infernal Field')) {
				value.comment.push(' (1.5&times; damage from Wildfire)');
			}
		}
		if (rejuv || field || terrain) {
			if (target && ['collisioncourse', 'electrodrift'].includes(move.id) &&
				(this.getMoveEffectiveness(pokemon, move, moveType, move.category, target, value) || 0) > 1) {
				value.modify(4 / 3, move.name);
			}
			const beforeField = value.value;
			if (field === 'Fairy Tale Field') value.abilityModify(1.5, 'Queenly Majesty');
			if (move.id === 'sludgewave' && ['Water Surface Field', 'Underwater Field'].includes(field) &&
				(Number(this.battle.fieldState.pollution) || 0) > 0) {
				value.modify(1.3, 'Field pollution');
			}
			move = {...move, type: moveType};
			if (this.battle.hasPseudoWeather('Volcanic Field')) {
				if (moveType === 'Fire' && pokemon.isGrounded(serverPokemon) && !semiInvulnerable) {
					value.modify(1.5, 'Volcanic Field');
				} else if (moveType === 'Ice' || (moveType === 'Grass' && (target?.isGrounded() ?? true) && !targetSemiInvulnerable)) {
					value.modify(0.5, 'Volcanic Field');
				} else if (['clearsmog','smog'].includes(move.id)) {
					value.modify(2, 'Terrain Boost')
				} else if (['rockslide', 'smackdown', 'thousandarrows', 'infernalparade'].includes(move.id)) {
					value.modify(1.5, 'Terrain Boost')
				} else if (['continentalcrush', 'sandtomb','defog', 'gust', 'hurricane', 'razorwind', 'supersonicskystrike', 'tailwind', 'twister', 'whirlwind',
					'hydrovortex', 'muddywater', 'oceanicoperetta','sparklingaria','surf','waterpledge','watersport','waterspout','sludgewave'].includes(move.id)) {
					value.modify(1.3, 'Terminate Terrain Boost')
				}

			}
			if (this.battle.hasPseudoWeather('Corrosive Mist Field')) {
				if (move.id === 'mistyexplosion' && terrain !== 'Misty Terrain' && pokemon.isGrounded(serverPokemon)) value.modify(1.5, field);
				value.abilityModify(1.5, 'Corrosion');
				if (moveType === 'Fire') {
					value.modify(1.5, 'Terrain Boost')
				}
				if (['acidspray','appleacid','bubble','bubblebeam','clearsmog','smog','sparklingaria'].includes(move.id)) {
					value.modify(1.5, 'Terrain Boost')
				}
				if (['bleakwindstorm', 'burningjealousy', 'eruption', 'explosion', 'firepledge', 'flameburst', 'gust',
					'heatwave', 'hurricane', 'incinerate', 'infernooverdrive', 'lavaplume', 'mindblown', 'razorwind',
					'searingshot', 'seedflare', 'selfdestruct', 'supersonicskystrike', 'twister'].includes(move.id)) {
					value.modify(1.3, 'Terminate Terrain Boost')
				}
			}
			if (this.battle.hasPseudoWeather('Icy Field')) {
				if (move.id === 'chillingwater') value.modify(1.5, field);
				if (move.id === 'hydrosteam') value.modify(0.5, field);
				if (moveType === 'Ice' || move.id === 'bittermalice') {
					value.modify(1.5, 'Terrain Boost')
				}
				if (moveType === 'Fire' || ['scald', 'steameruption'].includes(move.id)) {
					value.modify(0.5, 'Terrain Weaken')
				}
				if (move.id === 'steameruption' || (['hydrosteam', 'matchagotcha', 'scald'].includes(move.id) && Number(this.battle.fieldState.melting) >= 1)) {
					value.modify(1.3, 'Icy Field');
				}
				if (['burningjealousy', 'eruption','firepledge','flameburst','heatwave','incinerate','infernooverdrive','lavaplume','magmadrift','mindblown','ragingfury','searingshot'].includes(move.id)) {
						value.modify(1.3, 'Terminate Terrain Boost')
				}
			}
			if (this.battle.hasPseudoWeather('Water Surface Field')) {
				if (move.id === 'tripledive') value.modify(1.2, field);
				if (moveType === 'Water' || (moveType === 'Electric' && (target?.isGrounded() ?? true))) {
					value.modify(1.5, 'Terrain Boost')
				}
				if (move.priority > 0) {
					value.abilityModify(1.5, 'Propeller Tail');
				}
				if (['dive', 'hydrovortex', 'muddywater', 'octazooka', 'originpulse', 'surf', 'whirlpool', 'sludgewave'].includes(move.id)) {
					value.modify(1.2, 'Terrain Boost')
				}
				if (moveType === 'Fire' && (target?.isGrounded() ?? true)) {
					value.modify(0.5, 'Terrain Weaken')
				}
				if (['aciddownpour', 'anchorshot', 'dive','gravapple','gravity', 'tripledive','blizzard', 'glaciate','subzeroslammer'].includes(move.id)) {
					value.modify(1.3, 'Terminate Terrain Boost')
				}
			}
			if (this.battle.hasPseudoWeather('Underwater Field')) {
				if (move.id === 'jetpunch') value.modify(1.5, field);
				if (moveType === 'Electric') {
					value.modify(2, 'Terrain Boost')
				}
				if (['anchorshot', 'dragondarts'].includes(move.id)) {
					value.modify(2, 'Terrain Boost')
				}
				if (moveType === 'Water') {
					value.modify(1.5, 'Terrain Boost')
				}
				if (move.id === 'waterpulse') {
					value.modify(1.5, 'Terrain Boost')
				}
				if (move.priority > 0) {
					value.abilityModify(1.5, 'Propeller Tail');
				}
				if (!['Ground', 'Water'].includes(moveType) && !['dragondarts', 'gravapple'].includes(move.id) &&
					!this.pokemonHasType(pokemon, 'Water') && move.category === 'Physical' &&
					!['Eelevate', 'Steelworker', 'Swift Swim'].includes(pokemon.effectiveAbility(serverPokemon))) {
					value.modify(0.5, 'Terrain Weaken')
				}
				if (['bounce','fly','dive','tripledive','skydrop','aciddownpour'].includes(move.id)) {
					value.modify(1.3, 'Terminate Terrain Boost')
				}
			}
			if (this.battle.hasPseudoWeather('Murkwater Surface Field')) {
				if (['Water', 'Poison'].includes(moveType)) value.modify(1.5, field);
				if (['mudbarrage','mudbomb','mudshot','mudslap','thousandwaves','appleacid','smackdown','acid','acidspray','brine'].includes(move.id)){
					value.modify(1.5, 'Terrain Boost')
				}
				if (moveType === 'Electric' && (target?.isGrounded() ?? true)){
					value.modify(1.3, 'Terrain Boost')
				}
				if (['whirlpool','blizzard','glaciate','subzeroslammer'].includes(move.id)) {
					value.modify(1.3, 'Terminate Terrain Boost')
				}
			}
			if (this.battle.hasPseudoWeather('Dragons Den Field')) {
				if (['makeitrain', 'payday', 'terastarstorm'].includes(move.id)) value.modify(1.5, field);
				if (['smackdown','thousandarrows', 'dragonascent','lusterpurge','mistball'].includes(move.id)) {
					value.modify(2, 'Terrain Boost')
				}
				if (moveType === 'Ice') value.modify(0.5, field);
				if (['Fire', 'Dragon'].includes(moveType)) {
					value.modify(1.5, 'Terrain Boost')
				}
				if (['rockclimb','strength','diamondstorm','matrixshot','powergem','earthpower','lavaplume','magmastorm','magmadrift','shelltrap','megakick','stompingtantrum'].includes(move.id)) {
					value.modify(1.5, 'Terrain Boost')
				}
				if (moveType === 'Water') {
					value.modify(0.5, 'Terrain Weaken')
				}
				if (['glaciate', 'hydrovortex', 'mistball', 'oceanicoperetta', 'subzeroslammer'].includes(move.id)) {
					value.modify(1.3, 'Terminate Terrain Boost')
				}
			}
			if (this.battle.hasPseudoWeather('Frozen Dimensional Field')) {
				if (['Dark', 'Ice'].includes(moveType)) value.modify(1.5, field);
				if (moveType === 'Ghost') value.modify(1.3, field);
				if (['bitterblade', 'bittermalice', 'blackholeeclipse', 'fierywrath', 'freezingglare', 'lashout', 'outrage',
					'rage', 'ragingfury', 'roaroftime', 'stompingtantrum', 'thrash'].includes(move.id)) {
					value.modify(1.5, 'Terrain Boost')
				}
				if (['darkpulse','hydropump','muddywater','nightslash','surf','waterpulse','hyperspacehole','hyperspacefury'].includes(move.id)) {
					value.modify(1.2, 'Terrain Boost')
				}
				if (['eruption', 'infernooverdrive', 'lavaplume'].includes(move.id) ||
					(Number(this.battle.fieldState.transformation) === 1 && ['burningjealousy', 'firepledge', 'flameburst', 'heatwave', 'incinerate', 'mindblown', 'ragingfury', 'searingshot'].includes(move.id))) {
					value.modify(1.3, field);
				}
			}
			if (this.battle.hasPseudoWeather('Sky Field')) {
				if (moveType === 'Flying') {
					value.modify(1.5, 'Terrain Boost')
				}
				value.abilityModify(1.5, 'Long Reach');
				if (['dive','twister','aeroblast','bleakwindstorm','dragonascent','dragondarts',
					'esperwing','fairywind','flyingpress','gravapple','icywind','ominouswind',
					'razorwind','silverwind','skyuppercut','steelwing','thunder','thunderbolt','thundershock'].includes(move.id)) {
					value.modify(1.5, 'Terrain Boost')
				}
				if (['sandsearstorm','springtidestorm','wildboltstorm','gravapple','gravity','ingrain','smackdown','thousandarrows'].includes(move.id)) {
					value.modify(1.3, 'Terrain Boost')
				}
			}
			if (this.battle.hasPseudoWeather('Infernal Field')) {
				if (move.id === 'earthpower') value.modify(1.5, field);
				if (['punishment','smog','dreameater'].includes(move.id)) {
					value.modify(2)
				}
				if (['Dark', 'Fire'].includes(moveType)) value.modify(1.5, field);
				if (['blastburn','infernalparade','inferno','infernooverdrive','precipiceblades','ragingfury'].includes(move.id)) {
					value.modify(1.5, 'Terrain Boost')
				}
				if (['glaciate','judgment','originpulse','purify'].includes(move.id)) {
					value.modify(1.3)
				}
				if (moveType === 'Water' || (moveType === 'Fairy' && move.category === 'Special')) {
					value.modify(0.5)
				}
			}
			if (this.battle.hasPseudoWeather('Dark Crystal Cavern Field')) {
				if (move.id === 'tectonicrage' || (Number(this.battle.fieldState.transformation) === 1 && ['bulldoze', 'earthquake', 'fissure', 'magnitude'].includes(move.id))) {
					value.modify(1.3, field);
				}
				if (['terastarstorm', 'aurorabeam', 'dazzlinggleam', 'diamondstorm', 'doomdesire', 'flashcannon', 'luminacrash', 'lusterpurge', 'mirrorbeam', 'mirrorshot', 'moongeistbeam', 'photongeyser', 'powergem', 'signalbeam', 'technoblast'].includes(move.id)) value.modify(1.5, field);
				if (['prismaticlaser'].includes(move.id)) {
					value.modify(2)
				}
				if (['blackholeeclipse','darkpulse', 'nightdaze', 'nightslash', 'menacingmoonrazemaelstrom', 'shadowball', 'shadowbone', 'shadowclaw', 'shadowforce', 'shadowpunch', 'shadowsneak'].includes(move.id)) {
					value.modify(1.5, 'Terrain Boost')
				}
				if (move.id === 'lightthatburnsthesky') {
					value.modify(0.5)
				}
			}
			if (field === 'Deux Finalis Field') {
				if (['Dark', 'Dragon'].includes(moveType) || (moveType === 'Normal' && target?.getSpeciesForme() !== 'Yveltal-Salt') ||
					(moveType === 'Rock' && target && (this.pokemonHasType(target, 'Water') || this.pokemonHasType(target, 'Steel'))) ||
					(moveType === 'Water' && target && target.hp * 2 <= target.maxhp) ||
					(moveType === 'Fairy' && move.category === 'Special')) value.modify(1.5, field);
				if (move.id === 'brine' && target && target.hp * 2 > target.maxhp) value.modify(2, field);
				if (move.id === 'smellingsalts' && target && target.status !== 'par') value.modify(2, field);
				if (['doomdesire', 'lightofruin', 'oblivionwing', 'saltcure'].includes(move.id)) value.modify(2, field);
				if (['ancientpower', 'bitterblade', 'bittermalice', 'coldtruth', 'diamondstorm', 'dynamaxcannon', 'eternabeam',
					'flashcannon', 'hydrovortex', 'hyperspacefury', 'hyperspacehole', 'judgment', 'lusterpurge', 'multipulse', 'phantomforce',
					'roaroftime', 'shadowball', 'shadowclaw', 'shadowforce', 'shadowsneak', 'spacialrend', 'technoblast', 'terastarstorm'].includes(move.id)) value.modify(1.5, field);
				if (['brine', 'darkpulse', 'nightdaze', 'radiantclaw'].includes(move.id)) value.modify(1.2, field);
			}
			if (field === 'Rainbow Field' || terrain === 'Rainbow Terrain') {
				if (moveType === 'Normal' && move.category === 'Special' && !['Blessed Field', 'Deux Finalis Field'].includes(field)) {
					value.modify(field === 'Rainbow Field' ? 1.5 : 1.3);
				}
				if (['aurorabeam', 'dazzlinggleam', 'dragonpulse', 'firepledge', 'fleurcannon', 'grasspledge',
					'heartstamp', 'hiddenpower', 'judgment', 'luminacrash', 'mirrorbeam', 'mistball', 'moonblast', 'mysticalfire',
					'oceanicoperetta', 'prismaticlaser', 'relicsong', 'sacredfire', 'secretpower', 'silverwind',
					'solarbeam', 'solarblade', 'sparklingaria', 'triattack', 'twinkletackle', 'waterpledge',
					'weatherball', 'zenheadbutt'].includes(move.id)) {
					value.modify(1.5, 'Terrain Boost');
					if (field === 'Rainbow Field' && terrain === 'Rainbow Terrain') value.modify(1.5, terrain);
				} else if (field === 'Rainbow Field' && ['lightthatburnsthesky', 'sandsearstorm'].includes(move.id)) {
					value.modify(1.3)
				} else if (field === 'Rainbow Field' && ['darkpulse', 'neverendingnightmare', 'nightdaze', 'shadowball'].includes(move.id)) {
					value.modify(0.5, 'Terrain Boost')
				}
			}
			if (this.battle.hasPseudoWeather('Crystal Cavern Field')) {
				if (['darkpulse', 'lightthatburnsthesky', 'nightdaze', 'tectonicrage'].includes(move.id) || ((Number(this.battle.fieldState.transformation) || 0) === 1 &&
					['bulldoze', 'earthquake', 'fissure', 'magnitude'].includes(move.id))) {
					value.modify(1.3, 'Crystal Cavern Field');
				}
				if (['Rock', 'Dragon'].includes(moveType)) {
					value.modify(1.5)
				}
				if (['ancientpower', 'diamondstorm', 'judgment', 'lusterpurge', 'multiattack', 'powergem', 'prismaticlaser',
					'rockclimb', 'rocksmash', 'rocktomb', 'strength', 'terastarstorm'].includes(move.id)) {
					value.modify(1.5, 'Terrain Boost')
				}
				if (['aurorabeam', 'dazzlinggleam', 'doomdesire', 'flashcannon', 'luminacrash', 'menacingmoonrazemaelstrom',
					'mirrorbeam', 'mirrorshot', 'moongeistbeam', 'photongeyser', 'signalbeam', 'technoblast'].includes(move.id)) {
					value.modify(1.3)
				}
			}
			if (this.battle.hasPseudoWeather('Blessed Field')) {
				if (['Normal', 'Fairy'].includes(moveType) && move.category === 'Special') {
					value.modify(1.5)
				}
				if (['Dragon', 'Psychic'].includes(moveType)) {
					value.modify(1.2)
				}
				if ((moveType === 'Dark' && move.category === 'Special') || moveType === 'Ghost') {
					value.modify(0.5)
				}
				if (['bitterblade', 'eeriespell'].includes(move.id)) value.modify(0.5, field);
				if (['ominouswind', 'phantomforce', 'shadowforce', 'spectralscream', 'lightthatburnsthesky'].includes(move.id)) value.modify(1.3, field);
				if (['extremespeed', 'judgment', 'sacredfire', 'mysticalfire', 'mysticalpower', 'magicalleaf', 'ancientpower', 'sacredsword', 'return'].includes(move.id)) {
					value.modify(1.5, 'Terrain Boost')
				}
				if (['aeroblast', 'astralbarrage', 'behemothbash', 'behemothblade', 'bleakwindstorm', 'collisioncourse',
					'crushgrip', 'diamondstorm', 'doomdesire', 'doubleironbash', 'dragonascent', 'dragonenergy', 'electrodrift',
					'fleurcannon', 'freezingglare', 'genesissupernova', 'glaciallance', 'hyperspacehole', 'ivycudgel',
					'landswrath', 'lusterpurge', 'menacingmoonrazemaelstrom', 'mistball', 'moongeistbeam', 'multipulse',
					'oblivionwing', 'originpulse', 'precipiceblades', 'prismaticlaser', 'psychoboost', 'psystrike', 'relicsong',
					'roaroftime', 'sandsearstorm', 'searingsunrazesmash', 'secretsword', 'spacialrend', 'springtidestorm',
					'sunsteelstrike', 'terastarstorm', 'thundercage', 'thunderouskick', 'vcreate', 'wildboltstorm'].includes(move.id)) {
					value.modify(1.3)
				}
			}
			if (this.battle.hasPseudoWeather('Fairy Tale Field')) {
				if (move.flags.slicing || ['Steel', 'Fairy'].includes(moveType)) value.modify(1.5, field);
				else if (moveType === 'Dragon') value.modify(2, field);
				if (['ancientpower', 'armorcannon', 'behemothbash', 'eeriespell', 'fleurcannon', 'magicalleaf',
					'menacingmoonrazemaelstrom', 'moongeistbeam', 'mysticalfire', 'oceanicoperetta', 'relicsong', 'smartstrike',
					'sparklingaria'].includes(move.id)) {
					value.modify(1.5)
				}
				if (['drainingkiss', 'mistball'].includes(move.id)) {
					value.modify(2.0)
				}
			}
			if (field === 'Starlight Arena Field' && (!value.tryWeather() || this.battle.weather === 'deltastream')) {
				if (move.id === 'meteorbeam') value.modify(2, field);
				if (move.id === 'lightthatburnsthesky') value.modify(1.3, field);
				if (['Dark', 'Psychic'].includes(moveType)) {
					value.modify(1.5);
				} else if (moveType === 'Fairy') {
					value.modify(1.3);
				}
				if (['aurorabeam', 'bloodmoon', 'dazzlinggleam', 'flashcannon', 'luminacrash', 'lusterpurge', 'mirrorbeam',
					'mirrorshot', 'moonblast', 'nightdaze', 'nightslash', 'photongeyser', 'prismaticlaser', 'signalbeam',
					'solarbeam', 'technoblast'].includes(move.id)) {
					value.modify(1.5)
				} else if (move.id === 'doomdesire') {
					value.modify(4)
				} else if (['blackholeeclipse', 'cometpunch', 'dracometeor', 'hyperspacefury', 'hyperspacehole',
					'lightthatburnsthesky', 'menacingmoonrazemaelstrom', 'meteorassault', 'meteormash', 'moongeistbeam',
					'searingsunrazesmash', 'spacialrend', 'sunsteelstrike', 'swift', 'tachyoncutter', 'terastarstorm'].includes(move.id)) {
					value.modify(2)
				}
			}
			if (this.battle.hasPseudoWeather('New World Field')) {
				if (move.id === 'meteorbeam') value.modify(2, field);
				if (move.id === 'terastarstorm') value.modify(1.3, field);
				if (moveType === 'Dark') {
					value.modify(1.5)
				}
				if (['ancientpower', 'blackholeeclipse', 'bloodmoon', 'cometpunch', 'dracometeor', 'eternabeam', 'futuresight',
					'hyperspacefury', 'hyperspacehole', 'lightthatburnsthesky', 'meteormash', 'moonblast', 'spacialrend', 'swift',
					'tachyoncutter', 'terastarstorm', 'vacuumwave'].includes(move.id)) {
					value.modify(2);
				}
				if (['aeroblast', 'astralbarrage', 'aurorabeam', 'behemothbash', 'behemothblade', 'bleakwindstorm', 'blueflare',
					'boltstrike', 'collisioncourse', 'continentalcrush', 'coreenforcer', 'crushgrip', 'dazzlinggleam',
					'diamondstorm', 'doubleironbash', 'dragonascent', 'dragonenergy', 'dynamaxcannon', 'earthpower',
					'electrodrift', 'eruption', 'fierywrath', 'flashcannon', 'fleurcannon', 'freezeshock', 'freezingglare',
					'fusionbolt', 'fusionflare', 'genesissupernova', 'glaciallance', 'glaciate', 'hydrosteam', 'iceburn',
					'ivycudgel', 'judgment', 'landswrath', 'luminacrash', 'lusterpurge', 'magmastorm', 'malignantchain',
					'menacingmoonrazemaelstrom', 'mightycleave', 'mindblown', 'mirrorbeam', 'mirrorshot', 'mistball',
					'moongeistbeam', 'multiattack', 'mysticalpower', 'oblivionwing', 'originpulse', 'photongeyser', 'plasmafists',
					'powergem', 'precipiceblades', 'prismaticlaser', 'psyblade', 'psychoboost', 'psystrike', 'relicsong',
					'roaroftime', 'sacredfire', 'sacredsword', 'sandsearstorm', 'searingshot', 'searingsunrazesmash',
					'secretsword', 'seedflare', 'shadowforce', 'signalbeam', 'soulstealing7starstrike', 'spectralthief',
					'springtidestorm', 'steameruption', 'sunsteelstrike', 'surgingstrikes', 'technoblast', 'thousandarrows',
					'thousandwaves', 'thundercage', 'thunderclap', 'thunderouskick', 'vcreate', 'wickedblow', 'wildboltstorm'].includes(move.id)) {
					value.modify(1.5)
				}
				if (['bulldoze', 'magnitude', 'earthquake'].includes(move.id)) {
					value.modify(0.25);
				}
				if (move.id === 'doomdesire') {
					value.modify(4)
				}
			}
			if (this.battle.hasPseudoWeather('Dimensional Field')) {
				if (['Dark', 'Shadow'].includes(moveType)) value.modify(1.5, field);
				if (moveType === 'Ghost') value.modify(1.3, field);
				if (move.id === 'blackholeeclipse') value.modify(2, field);
				if (moveType === 'Fairy') {
					value.modify(0.5)
				}
				if (['bitterblade', 'bittermalice', 'dynamaxcannon', 'eternabeam', 'fierywrath', 'freezingglare',
					'hyperspacefury', 'hyperspacehole', 'lashout', 'outrage', 'ragingfury', 'roaroftime', 'shadowforce',
					'spacialrend', 'stompingtantrum', 'temperflare', 'thrash', 'thunderouskick'].includes(move.id)) {
					value.modify(1.5)
				}
				if (['darkpulse', 'nightdaze'].includes(move.id)) {
					value.modify(1.2);
				};
				if (['freezeshock', 'glaciate', 'iceburn', 'precipiceblades', 'seedflare'].includes(move.id) ||
					((Number(this.battle.fieldState.transformation) || 0) === 1 && ['blizzard', 'coldtruth', 'sheercold'].includes(move.id))) {
					value.modify(1.3)
				}
			}
			if (this.battle.hasPseudoWeather('Haunted Field')) {
				if (['burningjealousy', 'bitterblade', 'torchsong'].includes(move.id)) value.modify(1.5, field);
				if (moveType === 'Ghost') {
					value.modify(1.5)
				}
				if (['firespin', 'flameburst', 'flamecharge', 'inferno', 'astonish', 'boneclub', 'bonerush', 'bonemerang'].includes(move.id)) {
					value.modify(1.5)
				}
				if (move.id === 'shadowbone') {
					value.modify(1.2);
				};
				if (['judgment', 'originpulse', 'purify', 'sacredfire', 'dazzlinggleam'].includes(move.id)) {
					value.modify(1.3)
				}
			}
			if (this.battle.hasPseudoWeather('Bewitched Woods Field')) {
				if (['Fairy', 'Grass'].includes(moveType)) {
					value.modify(1.5)
				}
				if (moveType === 'Dark') {
					value.modify(1.3)
				}
				if (['hex', 'mysticalfire', 'spiritbreak'].includes(move.id)) {
					value.modify(1.5);
				};
				if (['aurorabeam', 'bubblebeam', 'chargebeam', 'flashcannon', 'hyperbeam', 'icebeam', 'magicalleaf', 'mirrorbeam', 'psybeam', 'signalbeam'].includes(move.id)) {
					value.modify(1.4);
				};
				if (['darkpulse', 'moonblast', 'nightdaze', 'vorpalblade'].includes(move.id)) {
					value.modify(1.2);
				}
			}
			if (this.battle.hasPseudoWeather('Chess Board Field')) {
				if (['ancientpower', 'continentalcrush', 'psychic', 'secretpower', 'shatteredpsyche', 'strength', 'kowtowcleave', 'thunderclap', 'upperhand', 'fakeout', 'feint', 'feintattack', 'firstimpression', 'shadowsneak', 'smartstrike', 'suckerpunch'].includes(move.id)) {
					value.modify(1.5);
				};
				if (move.id === 'barrage') value.modify(2, 'Chess Board Field');
				const chessMove = ['ancientpower', 'barrage', 'continentalcrush', 'psychic', 'secretpower', 'shatteredpsyche', 'strength'].includes(move.id);
				const confused = !!target?.volatiles['confusion'];
				const ability = toID(target?.ability);
				if (chessMove && ['adaptability', 'anticipation', 'synchronize', 'telepathy'].includes(ability)) {
					value.modify(0.5, 'Chess Board Field');
				}
				if (chessMove && (confused || ['defeatist', 'klutz', 'oblivious', 'simple', 'unaware'].includes(ability))) {
					value.modify(2, 'Chess Board Field');
				}
				if (value.tryAbility('Gorilla Tactics') || value.tryAbility('Reckless')) value.modify(1.2, 'Chess Board Field');
				if (serverPokemon.chessPiece !== 'queen') value.abilityModify(1.5, 'Queenly Majesty');
				if (serverPokemon.chessPiece === 'queen' && target) value.modify(1.5, 'Queen');
				if (value.tryAbility('Illusion') && pokemon.getSpeciesForme() !== serverPokemon.speciesForme) {
					value.modify(1.2, 'Illusion');
				}
				value.abilityModify(Math.min(2, 1 + 1.25 * (1 - serverPokemon.hp / serverPokemon.maxhp)), 'Competitive');
			}
			if (this.battle.hasPseudoWeather('Big Top Arena Field')) {
				if (['makeitrain', 'aquastep', 'flowertrick'].includes(move.id)) value.modify(1.5, field);
				if ((moveType === 'Fighting' && move.category === 'Physical') || ['behemothbash', 'blazekick', 'bodyslam',
					'bounce', 'brutalswing', 'bulldoze', 'continentalcrush', 'crabhammer', 'doubleironbash', 'dragonhammer',
					'dragonrush', 'dualchop', 'earthquake', 'gigaimpact', 'gigatonhammer', 'glaiverush', 'gravapple', 'hardpress',
					'headlongrush', 'heatcrash', 'heavyslam', 'highhorsepower', 'icehammer', 'iciclecrash', 'irontail',
					'ivycudgel', 'magnitude', 'meteormash', 'mightycleave', 'pound', 'skydrop', 'slam', 'smackdown', 'stomp',
					'stompingtantrum', 'strength', 'supercellslam', 'temperflare', 'woodhammer'].includes(move.id)) {
					const strong = ['guts', 'hugepower', 'purepower', 'sheerforce'].includes(toID(serverPokemon.ability || pokemon.ability));
					const atk = pokemon.boosts.atk || 0;
					const rolls = [(strong ? 13 : 0) + atk, (strong ? 14 : 13) + atk];
					const power = [value.value, value.maxValue || value.value];
					for (let i = 0; i < rolls.length; i++) {
						power[i] *= [0.5, 0.5, 1, 1, 1, 1, 1, 1, 1.5, 1.5, 1.5, 1.5, 2, 2, 3][Math.max(0, Math.min(14, rolls[i]))];
					}
					const [min, max] = power;
					if (min === max) value.set(min, 'Big Top Arena Field');
					else value.setRange(min, max, 'Big Top Arena Field');
				}
				if (['acrobatics', 'fly', 'firelash', 'powerwhip', 'vinewhip', 'fierydance', 'petaldance', 'revelationdance', 'firstimpression', 'drumbeating'].includes(move.id) || move.flags.sound) {
					value.modify(1.5);
				};
				if (move.id === 'payday') {
					value.modify(1.5);
				}
			}
			if (this.battle.hasPseudoWeather('Factory Field')) {
				if (['aurawheel', 'bulldoze', 'discharge', 'earthquake', 'explosion', 'fissure', 'gigavolthavoc', 'lightthatburnsthesky', 'magnitude', 'overdrive', 'selfdestruct', 'tectonicrage'].includes(move.id)) {
					value.modify(1.3, field);
				}
			if (move.id === 'superumdmove' && move.category === 'Physical') value.modify(1.3, field);
				if (['doubleironbash', 'flashcannon', 'geargrind', 'gyroball', 'magnetbomb'].includes(move.id)) {
					value.modify(2);
				};
				if (['spinout', 'steamroller', 'superumdmove', 'technoblast'].includes(move.id)) {
					value.modify(1.5);
				};
				if (moveType === 'Electric') {
					value.modify(1.2);
				};
			}
			if (this.battle.hasPseudoWeather('Short-Circuit Field')) {
				if (move.id === 'luminacrash') value.modify(1.5, field);
				if (moveType === 'Electric') {
					const index = Number(this.battle.fieldState.electricModifierIndex) || 0;
					value.modify(terrain === 'Electric Terrain' ? 2 : [0.8, 1.5, 0.5, 1.2, 2][index], 'Short-Circuit Field');
				}
				if (move.id === 'steelbeam') {
					value.modify(10/6);
				}
			if (move.id === 'superumdmove' && move.category === 'Special') value.modify(1.3, field);
				if (['geargrind', 'superumdmove', 'dazzlinggleam', 'gyroball', 'hydrovortex', 'magnetbomb', 'muddywater', 'surf', 'flashcannon'].includes(move.id)) {
					value.modify(1.5)
				}
				if (['aurawheel', 'chargebeam', 'discharge', 'gigavolthavoc', 'iondeluge', 'overdrive', 'paraboliccharge', 'wildcharge', 'darkpulse', 'nightdaze', 'nightslash', 'phantomforce', 'shadowball', 'shadowbone', 'shadowclaw', 'shadowforce', 'shadowpunch', 'shadowsneak'].includes(move.id)) {
					value.modify(1.3)
				}
				if (move.id === 'lightthatburnsthesky') {
					value.modify(0.5);
				}
			}
			if (this.battle.hasPseudoWeather('Glitch Field')) {
				if (moveType === 'Psychic') {
					value.modify(1.2);
				}
			}
			if (this.battle.hasPseudoWeather('Mirror Arena Field')) {
				if (target && target.boosts.evasion > 0 && ['bubblebeam', 'chargebeam', 'fleurcannon', 'hyperbeam', 'icebeam', 'moongeistbeam',
					'originpulse', 'psybeam', 'solarbeam', 'triattack', 'twinbeam'].includes(move.id)) value.modify(2, field);
				if (move.id === 'mirrorshot') {
					value.modify(2);
				};
				if (['aurorabeam', 'signalbeam', 'flashcannon', 'lusterpurge', 'doomdesire', 'dazzlinggleam', 'technoblast', 'prismaticlaser', 'photongeyser'].includes(move.id)) {
					value.modify(1.5);
				}
			}
			if (this.battle.hasPseudoWeather('Corrupted Cave Field')) {
				if (moveType === 'Poison') {
					value.modify(1.5);
				}
				if (['Grass', 'Rock'].includes(moveType)) {
					value.modify(1.2);
				}
				if (moveType === 'Fairy') {
					value.modify(0.5);
				}
				if (moveType === 'Flying' && !move.flags.contact) {
					value.modify(0.5);
				}
				value.abilityModify(1.5, 'Corrosion');
				if (['appleacid', 'seedflare'].includes(move.id)) {
					value.modify(1.5);
				}
				if (['seedflare', 'solarbeam', 'solarblade', 'blastburn', 'eruption', 'heatwave', 'infernooverdrive', 'lavaplume'].includes(move.id)) {
					value.modify(1.3);
				}
			}
			if (this.battle.hasPseudoWeather('Colosseum Field')) {
				if (value.tryAbility('Skill Link') && move.multihit && Array.isArray(move.multihit) && move.multihit.length) {
					value.modify(1.2);
				}
				if (['beatup', 'fellstinger', 'payday', 'pursuit', 'reversal'].includes(move.id)) {
					value.modify(2);
				};
				if (['bonerush', 'boneclub', 'bonemerang', 'brutalswing', 'bulletpunch', 'clangingscales', 'clangoroussoulblaze', 'electroweb', 'firstimpression', 'leafblade', 'meteorassault', 'meteormash', 'nightslash', 'payback', 'punishment', 'psychocut', 'sacredsword', 'secretsword', 'smackdown', 'smartstrike', 'steamroller', 'submission', 'vinewhip'].includes(move.id)) {
					value.modify(1.5);
				};
				if (['anchorshot', 'crabhammer', 'dragonhammer', 'drillpeck', 'drillrun', 'firelash', 'icehammer', 'iciclespear', 'powerwhip', 'shadowbone', 'spiritshackle', 'stormthrow', 'suckerpunch', 'throatchop', 'woodhammer'].includes(move.id)) {
					value.modify(1.2);
				}
			}
			if (this.battle.hasPseudoWeather('Flower Garden Field')) {
				const growth = Number(this.battle.fieldState.growth) || 0;
				if (growth >= 2 && move.id === 'cut') value.modify(1.5, field);
				if (growth >= 2 && move.type === 'Grass') value.modify([1.1, 1.3, 1.5, 2][growth - 2], 'Flower Garden Field');
				if (growth >= 3 && move.type === 'Fire') value.modify(1.5, 'Flower Garden Field');
				if (growth >= 3 && move.type === 'Bug') value.modify(growth === 3 ? 1.5 : 2, 'Flower Garden Field');
				if (growth >= 3 && ['fleurcannon', 'flowertrick', 'springtidestorm', 'petalblizzard', 'petaldance'].includes(move.id)) {
					value.modify(growth === 3 ? 1.2 : 1.5, 'Flower Garden Field');
				}
			}
			if (this.battle.hasPseudoWeather('Concert Venue Field')) {
				if ((Number(this.battle.fieldState.hype) || 0) <= 1 && ['rage', 'thrash', 'frustration', 'outrage', 'stompingtantrum'].includes(move.id)) {
					value.modify(1.5, 'Concert Venue Field');
				}
				if (move.flags.sound) {
					value.modify(1.5);
				};
				if (['acid', 'acidspray', 'circlethrow', 'dragontail', 'drumbeating', 'fakeout', 'firstimpression', 'rollout'].includes(move.id)) {
					value.modify(1.5);
				}
			}
			if (this.battle.hasPseudoWeather('Back Alley Field')) {
				if (moveType === 'Dark' && move.category === 'Physical') {
					value.modify(1.5);
				};
				if (['Bug', 'Poison', 'Steel'].includes(moveType)) {
					value.modify(1.3);
				};
				if (moveType === 'Fairy') {
					value.modify(0.5);
				};
				if (['crushclaw', 'direclaw', 'dragonclaw', 'metalclaw', 'radiantclaw', 'shadowclaw'].includes(move.id)) value.modify(1.5, field);
				if (['aerialace', 'aircutter', 'airslash', 'aquacutter', 'behemothblade', 'ceaselessedge', 'crosspoison', 'cut', 'furycutter', 'hexingslash',
					'leafblade', 'nightslash', 'psychocut', 'razorleaf', 'razorshell', 'sacredsword', 'slashandburn', 'solarblade', 'slash', 'stoneaxe', 'xscissor', 
					'branchpoke', 'drillpeck', 'drillrun', 'falsesurrender', 'fellstinger', 'furyattack', 'gildedarrow', 'gildedhelix', 'glaciallance', 'hornattack', 
					'hornleech', 'megahorn', 'needlearm', 'peck', 'pinmissile', 'pluck', 'poisonjab', 'poisonsting', 'quicksilverspear', 'twineedle', 'smartstrike', 
					'firstimpression', 'beatup', 'infestation', 'payday', 'shadowsneak', 'smog', 'spectralthief', 'steamroller', 'technoblast'].includes(move.id)) {
					value.modify(1.5);
				};
				if (['boomburst', 'echoedvoice', 'hypervoice', 'uproar'].includes(move.id)) {
					value.modify(1.3);
				}
				if (!serverPokemon.item && ['covet', 'thief'].includes(move.id) && target &&
					(!target.volatiles['substitute'] || value.tryAbility('Infiltrator')) &&
					(target.effectiveAbility() !== 'Sticky Hold' || ['Mold Breaker', 'Teravolt', 'Turboblaze'].includes(pokemon.effectiveAbility(serverPokemon))) &&
					(!target.prevItem || target.item)) {
					value.setRange(value.value, (value.maxValue || value.value) * 2, 'If the target has a removable item');
				}
			}
			if (this.battle.hasPseudoWeather('City Field')) {
				if (moveType === 'Normal' && move.category === 'Physical') {
					value.modify(1.5);
				};
				if (['Bug', 'Poison', 'Steel'].includes(moveType)) {
					value.modify(1.3);
				};
				if (['firstimpression', 'beatup', 'payday', 'smog', 'steamroller', 'technoblast'].includes(move.id)) {
					value.modify(1.5);
				};
				if (['covet', 'pursuit', 'thief'].includes(move.id)) {
					value.modify(1.3)
				}
			}
			if (this.battle.hasPseudoWeather('Swamp Field')) {
				if (['Bug', 'Water', 'Grass'].includes(moveType)) {
					value.modify(1.3);
				};
				if (moveType === 'Fire') {
					value.modify(0.8);
				};
				if (['smackdown', 'thousandarrows', 'brine', 'gunkshot', 'hydrovortex', 'mudbarrage', 'mudbomb', 'mudshot', 'mudslap', 'muddywater', 'savagespinout', 'sludgewave'].includes(move.id)) {
					value.modify(1.5);
				};
				if (['bulldoze', 'earthquake', 'magnitude'].includes(move.id)) {
					value.modify(0.25);
				}
			}
			if (this.battle.hasPseudoWeather('Corrosive Field')) {
				value.abilityModify(1.5, 'Corrosion');
				if (['acid', 'acidspray', 'grassknot', 'snaptrap'].includes(move.id)) {
					value.modify(2);
				};
				if (['appleacid', 'mudbomb', 'mudslap', 'mudshot', 'muddywater', 'smackdown', 'thousandarrows', 'whirlpool'].includes(move.id)) {
					value.modify(1.5);
				};
				if (['seedflare'].includes(move.id)) {
					value.modify(1.3);
				};
			}
			if (this.battle.hasPseudoWeather('Desert Field')) {
				if ((moveType === 'Water' && !['hydrosteam', 'scald', 'steameruption'].includes(move.id) && pokemon.isGrounded(serverPokemon)) ||
					(moveType === 'Electric' && (target?.isGrounded() ?? true))) {
					value.modify(0.5);
				};
				if (['burnup', 'dig', 'needlearm', 'heatwave', 'hydrosteam', 'pinmissile', 'sandtomb', 'sandsearstorm', 'scald', 'scorchingsands', 'searingsunrazesmash', 'solarbeam', 'solarblade', 'steameruption', 'thousandwaves', 'bonemerang', 'boneclub', 'bonerush', 'shadowbone'].includes(move.id)) {
					value.modify(1.5);
				};
			}
			if (this.battle.hasPseudoWeather('Rocky Field')) {
				if (move.id === 'rocksmash') value.modify(2, field);
				if (moveType === 'Rock') {
					value.modify(1.5);
				};
				if (move.id === 'rocksmah') {
					value.modify(2);
				};
				if (['accelerock', 'bulldoze', 'earthquake', 'magnitude', 'rockclimb', 'strength'].includes(move.id)) {
					value.modify(1.5);
				}
			}
			if (this.battle.hasPseudoWeather('Forest Field')) {
				if (move.id === 'branchpoke') value.modify(1.5, field);
				const flooding = Number(this.battle.fieldState.flooding) || 0;
				if ((move.id === 'surf' && flooding >= 2) || (move.id === 'muddywater' && flooding >= 1)) {
					value.modify(1.3, 'Forest Field');
				}
				if (moveType === 'Grass') {
					value.modify(1.5);
				};
				if (moveType === 'Bug' && move.category === 'Special') {
					value.modify(1.5);
				};
				if (move.id === 'cut') {
					value.modify(2);
				};
				if (['aircutter', 'attackorder', 'electroweb', 'gravapple', 'airslash', 'breakingswipe', 'furycutter', 'galestrike', 'psychocut', 'slash'].includes(move.id)) {
					value.modify(1.5);
				};
				if (['surf', 'muddywater'].includes(move.id)) {
					value.modify(0.5);
				};
			}
			if (['Mountain Field', 'Snowy Mountain Field', 'Volcanic Top Field'].includes(field) && this.battle.weather === 'deltastream' &&
				(move.flags.wind || (moveType === 'Flying' && move.category === 'Special'))) value.weatherModify(1.5);
			if (this.battle.hasPseudoWeather('Volcanic Top Field')) {
				value.abilityModify(1.5, 'Long Reach');
				if (moveType === 'Fire' || moveType === 'Rock') {
					value.modify(1.5);
				};
				if (moveType === 'Flying') {
					value.modify(1.5);
				};
				if (moveType === 'Ice') {
					value.modify(0.5);
				};
				if (moveType === 'Water' && !['hydrosteam', 'scald', 'steameruption'].includes(move.id)) {
					value.modify(0.9);
				};
				if (['clearsmog', 'thunder', 'infernalparade', 'hydrosteam', 'scald', 'steameruption', 'gust', 'icywind', 'ominouswind', 'precipiceblades', 'razorwind', 'silverwind', 'smog', 'twister'].includes(move.id)) {
					value.modify(1.5);
				};
				if (['eruption', 'heatwave', 'lavaplume', 'magmadrift', 'magmastorm'].includes(move.id)) value.modify(1.2);
				if (['bounce', 'fly', 'blizzard', 'glaciate', 'subzeroslammer'].includes(move.id)) {
					value.modify(1.3);
				};
				if (['hydropump', 'hydrovortex', 'muddywater', 'oceanicoperetta', 'sparklingaria', 'surf', 'waterpledge', 'waterspout', 'watersport'].includes(move.id)) {
					value.modify(0.5);
				};
			}
			if (this.battle.hasPseudoWeather('Wasteland Field')) {
				if (move.id === 'spitup') {
					value.modify(2);
				};
				if (['mudbomb', 'mudshot', 'mudslap', 'powerwhip', 'vinewhip'].includes(move.id)) {
					value.modify(1.5);
				};
				if (['gunkshot', 'octazooka', 'sludge', 'sludgebomb', 'sludgewave'].includes(move.id)) {
					value.modify(1.2);
				};
				if (['bulldoze', 'earthquake', 'magnitude'].includes(move.id)) {
					value.modify(0.25);
				};
			}
			if (this.battle.hasPseudoWeather('Beach Field')) {
				if (move.id === 'mudbarrage') value.modify(2, field);
				if (['mudbomb', 'mudshot', 'mudslap', 'sandtomb'].includes(move.id)) {
					value.modify(2);
				};
				if (['strength', 'brine', 'clangoroussoulblaze', 'crabhammer', 'hiddenpower', 'landswrath', 'muddywater', 'razorshell', 'sandsearstorm', 'scorchingsands', 'shellsidearm', 'shelltrap', 'smellingsalts', 'surf', 'thousandwaves', 'wavecrash'].includes(move.id)) {
					value.modify(1.5); 
				};
				if (['aurasphere', 'focusblast', 'focuspunch', 'storedpower', 'zenheadbutt'].includes(move.id)) {
					value.modify(1.3);
				};
				if (move.id === 'psychic') {
					value.modify(1.2);
				}
			}
			if (this.battle.hasPseudoWeather('Cave Field')) {
				if (['hyperdrill', 'drillrun', 'drumbeating'].includes(move.id)) value.modify(1.5, field);
				if ((move.id === 'blizzard' && Number(this.battle.fieldState.transformation) === 1) ||
					(move.id === 'dragonpulse' && (Number(this.battle.fieldState.dragonden) || 0) === 1) ||
					((Number(this.battle.fieldState.volcanic) || 0) === 1 && [
						'eruption', 'feverpitch', 'fusionflare', 'heatwave', 'lavaplume', 'magmadrift', 'overheat',
					].includes(move.id))) {
					value.modify(1.3, 'Cave Field');
				}
				if (moveType === 'Rock' && !move.flags.sound) {
					value.modify(1.5);
				};
				if (move.flags.sound) {
					value.modify(1.5);
				};
				if (moveType === 'Flying' && !move.flags.contact && !move.flags.sound) {
					value.modify(0.5);
				};
				if (move.id === 'rocktomb') {
					value.modify(1.5);
				};
				if (['diamondstorm', 'powergem', 'terastarstorm', 'aciddownpour', 'sludgewave', 'subzeroslammer', 'devastatingdrake', 'dracometeor'].includes(move.id) ) {
					value.modify(1.3);
				}
			}
			if (this.battle.hasPseudoWeather('Mountain Field')) {
				if (moveType === 'Rock') {
					value.modify(1.5);
				};
				if (moveType === 'Flying') {
					value.modify(1.5);
				};
				value.abilityModify(1.5, 'Long Reach');
				if (['hypervoice','circlethrow', 'stormthrow','avalanche', 'thunder', 'eruption', 'vitalthrow', 'fairywind', 'gust', 'icywind', 'mountaingale', 'ominouswind', 'razorwind', 'silverwind', 'twister'].includes(move.id)) {
					value.modify(1.5);
				};
				if (['bounce', 'fly', 'blizzard', 'glaciate', 'mountaingale', 'subzeroslammer', 'eruption', 'infernooverdrive', 'lavaplume', 'magmadrift'].includes(move.id)) {
					value.modify(1.3);
				}
			}
			if (this.battle.hasPseudoWeather('Snowy Mountain Field')) {
				if (['Rock', 'Ice', 'Flying'].includes(moveType)) {
					value.modify(1.5);
				};
				if (moveType === 'Fire') {
					value.modify(0.5);
				};
				value.abilityModify(1.5, 'Long Reach');
				if (move.id === 'icywind') {
					value.modify(2);
				};
				if (['fairywind', 'gust', 'chillingwater', 'avalanche', 'bittermalice', 'glaciate', 'powdersnow', 'circlethrow', 'stormthrow', 'vitalthrow', 'hypervoice', 'mountaingale', 'ominouswind', 'razorwind', 'silverwind', 'twister'].includes(move.id)) {
					value.modify(1.5);
				};
				if (['hydrosteam', 'scald', 'steameruption'].includes(move.id)) {
					value.modify(0.5);
				};
				if (['burningjealousy', 'firepledge', 'flameburst', 'heatwave', 'incinerate', 'infernooverdrive', 'lavaplume', 'mindblown', 'ragingfury', 'searingshot', 'bounce', 'fly', 'eruption', 'magmadrift'].includes(move.id)) {
					value.modify(1.3);
				};
			}
			if (this.battle.hasPseudoWeather('Deep Earth Field')) {
				if (moveType === 'Ground' && target && !this.pokemonHasType(target, 'Ground')) {
					value.modify(1.5, 'Deep Earth Field');
				}
				if (move.type === 'Rock') {
					value.modify(1.3);
				};
				if (move.type === 'Psychic') {
					value.modify(1.3);
				};
				if (move.priority < 0 || move.id === 'coreenforcer') {
					value.modify(1.3);
				};
				if (move.priority > 0) {
					value.modify(0.7);
				};
				if (['landswrath', 'precipiceblades', 'tectonicrage', 'smackdown', 'magnetbomb', 'coreenforcer', 'crushgrip'].includes(move.id)) {
					value.modify(2);
				};
				if (['ancientpower', 'bodypress', 'lowkick','spacialrend' , 'thousandarrows', 'thousandwaves', 'grassknot', 'crabhammer', 'hammerarm', 'icehammer', 'circlethrow', 'stormthrow', 'vitalthrow', 'bodyslam', 'dragonrush', 'fling', 'gravapple', 'heatcrash', 'heavyslam', 'iciclecrash', 'steamroller', 'stomp', 'submission'].includes(move.id)) {
					value.modify(1.5);
				};
			}
			if (rejuv && (field || terrain) && beforeTerrain && beforeField) {
				const change = value.round((afterTerrain / beforeTerrain) * (value.value / beforeField));
				if (change > 1) value.fieldIndicator = 'Up';
				if (change < 1 && (!value.maxValue || value.maxValue < beforeField)) value.fieldIndicator = 'Down';
			}
		}
		if (rejuv || field || terrain) {
			if (moveType === 'Electric' && value.tryAbility('Transistor')) {
				value.comment.push(` (${terrain === 'Electric Terrain' && !field ? 1.6 : 1.3}&times; attacking stat from Transistor)`);
			}
			if ((moveType === 'Fire' && ['Volcanic Field', 'Volcanic Top Field', 'Infernal Field'].includes(field) && value.tryAbility('Fire Mane')) ||
				(moveType === 'Steel' && field === 'Factory Field' && value.tryAbility('Steelworker')) ||
				(moveType === 'Dragon' && field === 'Dragons Den Field' && value.tryAbility("Dragon's Maw")) ||
				(moveType === 'Rock' && ['Rocky Field', 'Mountain Field', 'Snowy Mountain Field', 'Volcanic Top Field'].includes(field) && value.tryAbility('Rocky Payload'))) {
				value.comment.push(` (2&times; attacking stat from ${value.abilityName})`);
			}
			if (moveType === 'Fire' && field !== 'Frozen Dimensional Field') {
				if (value.tryAbility('Blaze') && (serverPokemon.hp <= serverPokemon.maxhp / 3 || field === 'Volcanic Field' ||
					field === 'Infernal Field' || (field === 'Volcanic Top Field' && pokemon.volatiles['blaze']))) {
					value.comment.push(' (1.5&times; attacking stat from Blaze)');
				}
				if (pokemon.volatiles['flashfire'] && value.tryAbility('Flash Fire')) value.comment.push(' (1.5&times; attacking stat from Flash Fire)');
			}
			if (moveType === 'Water' && value.tryAbility('Torrent') && (serverPokemon.hp <= serverPokemon.maxhp / 3 ||
				field === 'Underwater Field' || (field === 'Water Surface Field' && pokemon.isGrounded(serverPokemon)))) {
				value.comment.push(' (1.5&times; attacking stat from Torrent)');
			}
			if (moveType === 'Grass' && value.tryAbility('Overgrow')) {
				const growth = field === 'Flower Garden Field' ? Number(this.battle.fieldState.growth) : 0;
				if (serverPokemon.hp <= serverPokemon.maxhp / 3 || field === 'Forest Field' || (!field && terrain === 'Grassy Terrain') ||
					growth >= 3 || (growth === 2 && serverPokemon.hp <= serverPokemon.maxhp * 0.67)) {
					value.comment.push(` (${growth === 5 ? 2 : growth === 4 ? 1.8 : 1.5}&times; attacking stat from Overgrow)`);
				}
			}
			if (moveType === 'Bug' && value.tryAbility('Swarm') && (field === 'Forest Field' || field === 'Flower Garden Field' ||
				serverPokemon.hp <= serverPokemon.maxhp / 3)) {
				const growth = field === 'Flower Garden Field' ? Number(this.battle.fieldState.growth) : 0;
				value.comment.push(` (${growth === 5 ? 2 : growth >= 3 ? 1.8 : 1.5}&times; attacking stat from Swarm)`);
			}
			if (
				pokemon.terastallized && (pokemon.terastallized === move.type || pokemon.terastallized === 'Stellar') &&
				value.value > 0 && value.value < 60 && move.priority <= 0 && !move.multihit && !(
					(move.basePower === 0 || move.basePower === 150) && move.basePowerCallback
				)
			) {
				if (value.maxValue > 60) value.setRange(60, value.maxValue, 'Tera type BP minimum');
				else value.set(60, 'Tera type BP minimum');
			}

			if (this.battle.gen > 2 && serverPokemon.status === 'brn' && move.id !== 'facade' && move.category === 'Physical') {
				if (!value.tryAbility("Guts")) value.modify(0.5, 'Burn');
			}
			if (this.battle.gen > 2 && serverPokemon.status === 'frb' && move.id !== 'facade' && move.category === 'Special') {
				if (!value.tryAbility("Attunement")) value.modify(0.5, 'Frostbite');
			}
		}
		return value;
	}

	static incenseTypes: { [itemName: string]: Dex.TypeName } = {
		'Odd Incense': 'Psychic',
		'Rock Incense': 'Rock',
		'Rose Incense': 'Grass',
		'Sea Incense': 'Water',
		'Wave Incense': 'Water',
	};
	static itemTypes: { [itemName: string]: Dex.TypeName } = {
		'Black Belt': 'Fighting',
		'Black Glasses': 'Dark',
		'Charcoal': 'Fire',
		'Dragon Fang': 'Dragon',
		'Fairy Feather': 'Fairy',
		'Hard Stone': 'Rock',
		'Magnet': 'Electric',
		'Metal Coat': 'Steel',
		'Miracle Seed': 'Grass',
		'Mystic Water': 'Water',
		'Never-Melt Ice': 'Ice',
		'Poison Barb': 'Poison',
		'Sharp Beak': 'Flying',
		'Silk Scarf': 'Normal',
		'Silver Powder': 'Bug',
		'Soft Sand': 'Ground',
		'Spell Tag': 'Ghost',
		'Twisted Spoon': 'Psychic',
	};
	static orbUsers: { [speciesForme: string]: string[] } = {
		'Latias': ['Soul Dew'],
		'Latios': ['Soul Dew'],
		'Dialga': ['Adamant Crystal', 'Adamant Orb'],
		'Palkia': ['Lustrous Globe', 'Lustrous Orb'],
		'Giratina': ['Griseous Core', 'Griseous Orb'],
		'Venomicon': ['Vile Vial'],
	};
	static orbTypes: { [itemName: string]: Dex.TypeName[] } = {
		'Soul Dew': ['Psychic', 'Dragon'],
		'Adamant Crystal': ['Steel', 'Dragon'],
		'Adamant Orb': ['Steel', 'Dragon'],
		'Lustrous Globe': ['Water', 'Dragon'],
		'Lustrous Orb': ['Water', 'Dragon'],
		'Griseous Core': ['Ghost', 'Dragon'],
		'Griseous Orb': ['Ghost', 'Dragon'],
		'Vile Vial': ['Poison', 'Flying'],
	};
	static noGemMoves = [
		'Fire Pledge',
		'Fling',
		'Grass Pledge',
		'Struggle',
		'Water Pledge',
	];
	getItemBoost(move: Dex.Move, value: ModifiableValue, moveType: Dex.TypeName) {
		let item = this.battle.dex.items.get(value.serverPokemon.item);
		let itemName = item.name;
		let moveName = move.name;
		let species = this.battle.dex.species.get(value.serverPokemon.speciesForme);
		let isTransform = value.pokemon.volatiles.transform;
		let speciesName = isTransform && value.pokemon.volatiles.formechange?.[1] && this.battle.gen <= 4 ?
			this.battle.dex.species.get(value.pokemon.volatiles.formechange[1]).baseSpecies : species.baseSpecies;

		// Plates
		if (item.onPlate === moveType && !item.zMove) {
			value.itemModify(1.2);
			return value;
		}

		// Incenses
		if (BattleTooltips.incenseTypes[item.name] === moveType) {
			value.itemModify(1.2);
			return value;
		}

		// Type-enhancing items
		if (BattleTooltips.itemTypes[item.name] === moveType) {
			value.itemModify(this.battle.gen < 4 ? 1.1 : 1.2);
			return value;
		}

		// Light ball is a base power modifier in gen 4 only
		if (item.name === 'Light Ball' && this.battle.gen === 4 && speciesName === 'Pikachu') {
			value.itemModify(2);
			return value;
		}

		// Pokemon-specific items
		if (item.name === 'Soul Dew' && this.battle.gen < 7) return value;
		if (BattleTooltips.orbUsers[speciesName]?.includes(item.name) &&
			BattleTooltips.orbTypes[item.name]?.includes(moveType)) {
			value.itemModify(1.2);
			return value;
		}
		if (speciesName === 'Ogerpon') {
			const speciesForme = value.pokemon.getSpeciesForme();
			if (
				(speciesForme.startsWith('Ogerpon-Wellspring') && itemName === 'Wellspring Mask') ||
				(speciesForme.startsWith('Ogerpon-Hearthflame') && itemName === 'Hearthflame Mask') ||
				(speciesForme.startsWith('Ogerpon-Cornerstone') && itemName === 'Cornerstone Mask')
			) {
				value.itemModify(1.2);
				return value;
			}
		}

		// Gems
		if (BattleTooltips.noGemMoves.includes(moveName)) return value;
		if (itemName === moveType + ' Gem') {
			value.itemModify(this.battle.gen < 6 ? 1.5 : 1.3);
			return value;
		}

		if (itemName === 'Muscle Band' && move.category === 'Physical' ||
			itemName === 'Wise Glasses' && move.category === 'Special' ||
			itemName === 'Punching Glove' && move.flags['punch']) {
			value.itemModify(1.1);
		}

		if (value.rejuvTerrains && item.id === 'souldew' && ['Latias', 'Latios'].includes(speciesName) && moveType === 'Dark' &&
			['Dimensional Field', 'Frozen Dimensional Field', 'Infernal Field', 'Deux Finalis Field'].some(field => this.battle.hasPseudoWeather(field))) {
			value.itemModify(1.5);
		}
		return value;
	}
	getPokemonTypes(pokemon: Pokemon | ServerPokemon, preterastallized = false): readonly Dex.TypeName[] {
		if (!(pokemon as Pokemon).getTypes) {
			if (pokemon.fusion) {
				return Dex.getFusionTypes(this.battle.dex.species.get(pokemon.speciesForme).types, this.battle.dex.species.get(pokemon.fusion).types);
			}
			return this.battle.dex.species.get(pokemon.speciesForme).types;
		}

		return (pokemon as Pokemon).getTypeList(undefined, preterastallized);
	}
	pokemonHasType(pokemon: Pokemon | ServerPokemon, type: Dex.TypeName, types?: readonly Dex.TypeName[]) {
		if (!types) types = this.getPokemonTypes(pokemon);
		for (const curType of types) {
			if (curType === type) return true;
		}
		return false;
	}
	getAllyAbility(ally: Pokemon) {
		let serverPokemon;
		if (this.battle.myAllyPokemon) {
			serverPokemon = this.battle.myAllyPokemon[ally.slot];
		} else if (this.battle.myPokemon) {
			serverPokemon = this.battle.myPokemon[ally.slot];
		}
		return ally.effectiveAbility(serverPokemon);
	}
	getPokemonAbilityData(clientPokemon: Pokemon | null, serverPokemon: ServerPokemon | null | undefined) {
		const abilityData: {
			ability: string, baseAbility: string, possibilities: string[], abilities: string[], baseAbilities: string[],
		} = {
			ability: '', baseAbility: '', possibilities: [], abilities: [], baseAbilities: [],
		};
		if (clientPokemon) {
			if (clientPokemon.ability) {
				abilityData.ability = clientPokemon.ability || clientPokemon.baseAbility;
				abilityData.abilities = [abilityData.ability, ...(clientPokemon.innates || [])];
				if (clientPokemon.baseAbility) {
					abilityData.baseAbility = clientPokemon.baseAbility;
					abilityData.baseAbilities = [clientPokemon.baseAbility, ...(clientPokemon.baseInnates || [])];
				}
			} else {
				const speciesForme = clientPokemon.getSpeciesForme() || serverPokemon?.speciesForme || '';
				const species = this.battle.dex.species.get(speciesForme);
				if (species.exists && species.abilities) {
					abilityData.possibilities = Object.values(species.abilities);
					const isFranticFusions = this.battle.rules['Frantic Fusions Mod'];
					if (isFranticFusions || (this.battle.rules['Infinite Fusion Mod'] && clientPokemon.fusion)) {
						const fusionSpecies = this.battle.dex.species.get(isFranticFusions ? clientPokemon.name : clientPokemon.fusion);
						if (fusionSpecies.exists && fusionSpecies.name !== species.name) {
							for (const newAbility of Object.values(fusionSpecies.abilities)) {
								if (abilityData.possibilities.includes(newAbility)) continue;
								abilityData.possibilities.push(newAbility);
							}
						}
					}
				}
			}
		}
		if (serverPokemon) {
			if (!abilityData.ability) abilityData.ability = serverPokemon.ability || serverPokemon.baseAbility;
			if (!abilityData.baseAbility && serverPokemon.baseAbility) {
				abilityData.baseAbility = serverPokemon.baseAbility;
			}
			if (!abilityData.abilities.length) {
				abilityData.abilities = [abilityData.ability, ...serverPokemon.innates || []];
			}
			if (!abilityData.baseAbilities.length) {
				abilityData.baseAbilities = [abilityData.baseAbility, ...serverPokemon.baseInnates || []];
			}
		}
		if (abilityData.abilities.length === 0) abilityData.abilities = [abilityData.ability];
		return abilityData;
	}
	getPokemonAbilityText(
		clientPokemon: Pokemon | null,
		serverPokemon: ServerPokemon | null | undefined,
		isActive: boolean | undefined,
		hidePossible?: boolean
	) {
		let text = '';
		const abilityData = this.getPokemonAbilityData(clientPokemon, serverPokemon);
		if (!isActive) {
			// for switch tooltips, only show the original ability
			const ability = abilityData.baseAbility || abilityData.ability;
			const abilities = abilityData.baseAbility ? abilityData.baseAbilities : abilityData.abilities;
			if (ability) text = `<small>${TL.label(TL`Ability`)}</small>` + TL(this.battle.dex.abilities.get(ability));
			if (ability && abilities.length > 1) {
				text = '<small>Abilities:</small> ' + abilities.map(name => TL(this.battle.dex.abilities.get(name))).join(' / ');
			}
		} else {
			if (abilityData.ability) {
				const abilityName = abilityData.abilities.map(ability => TL(this.battle.dex.abilities.get(ability))).join(' / ');
				const label = abilityData.abilities.length > 1 ? '<small>Abilities:</small> ' : `<small>${TL.label(TL`Ability`)}</small>`;
				text = label + abilityName;
				const baseAbilityName = abilityData.baseAbilities.map(ability => TL(this.battle.dex.abilities.get(ability))).join(' / ');
				if (baseAbilityName && baseAbilityName !== abilityName) {
					text += ' ' + TL`(base: ${baseAbilityName})`;
				}
			}
		}
		const tier = this.battle.tier;
		if (!text && abilityData.possibilities.length && !hidePossible &&
			!(tier.includes('Almost Any Ability') || tier.includes('Hackmons') ||
				tier.includes('Inheritance') || tier.includes('Metronome'))) {
			let parenthetical = '';
			for (const next of abilityData.possibilities.map(ability => TL(this.battle.dex.abilities.get(ability)))) {
				parenthetical = parenthetical ? parenthetical + TL`, ${next}` : next;
			}
			text = '<small>' + TL.label(TL`Ability`) + '</small>' + TL`?` + TL` (${parenthetical})`;
		}
		return text;
	}
}

export class BattleStatGuesser {
	formatid: ID;
	dex: ModdedDex;
	moveCount: any = null;
	hasMove: any = null;

	ignoreEVLimits: boolean;
	useStatPoints: boolean;
	supportsEVs: boolean;
	supportsAVs: boolean;

	constructor(formatid: ID) {
		this.formatid = formatid;
		this.dex = formatid ? Dex.mod(formatid.slice(0, 4) as ID) : Dex;
		this.ignoreEVLimits = (
			this.dex.gen < 3 ||
			((this.formatid.endsWith('hackmons') || this.formatid.endsWith('bh')) && this.dex.gen !== 6) ||
			this.formatid.includes('metronomebattle') ||
			this.formatid.endsWith('norestrictions')
		);
		this.useStatPoints = this.formatid.includes('champions');
		this.supportsEVs = !this.formatid.includes('letsgo') && !this.useStatPoints;
		this.supportsAVs = !this.supportsEVs && this.formatid.endsWith('norestrictions');
	}
	guess(set: Dex.PokemonSet) {
		let role = this.guessRole(set);
		let comboEVs = this.guessEVs(set, role);
		let evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
		for (let stat in evs) {
			evs[stat as Dex.StatName] = comboEVs[stat as Dex.StatName] || 0;
		}
		let plusStat = comboEVs.plusStat || '' as const;
		let minusStat = comboEVs.minusStat || '' as const;
		return { role, evs, plusStat, minusStat, moveCount: this.moveCount, hasMove: this.hasMove };
	}
	guessRole(set: Dex.PokemonSet) {
		if (!set) return '?';
		if (!set.moves) return '?';

		let moveCount = {
			'Physical': 0,
			'Special': 0,
			'PhysicalAttack': 0,
			'SpecialAttack': 0,
			'PhysicalSetup': 0,
			'SpecialSetup': 0,
			'Support': 0,
			'Setup': 0,
			'Restoration': 0,
			'Offense': 0,
			'Stall': 0,
			'SpecialStall': 0,
			'PhysicalStall': 0,
			'Fast': 0,
			'Ultrafast': 0,
			'bulk': 0,
			'specialBulk': 0,
			'physicalBulk': 0,
		};
		let hasMove: { [moveid: string]: 1 } = {};
		let itemid = toID(set.item);
		let item = this.dex.items.get(itemid);
		let abilityid = toID(set.ability);

		let species = this.dex.species.get(set.species || set.name!);
		if (item.megaStone?.[species.name]) species = this.dex.species.get(item.megaStone[species.name]);
		if (!species.exists) return '?';
		let stats = this.getStats(species, set.fusion);

		if (set.moves.length < 1) return '?';
		let needsFourMoves = !['Unown', 'Ditto'].includes(species.baseSpecies);
		let hasFourValidMoves = set.moves.length >= 4 && !set.moves.includes('');
		let moveids = set.moves.map(toID);
		if (moveids.includes('lastresort' as ID)) needsFourMoves = false;
		if (!hasFourValidMoves && needsFourMoves && !this.formatid.includes('metronomebattle')) {
			return '?';
		}

		for (let i = 0, len = set.moves.length; i < len; i++) {
			let move = this.dex.moves.get(set.moves[i]);
			if (!move.exists) continue;
			hasMove[move.id] = 1;
			if (move.category === 'Status') {
				if (['batonpass', 'healingwish', 'lunardance'].includes(move.id)) {
					moveCount['Support']++;
				} else if (['metronome', 'assist', 'copycat', 'mefirst', 'photongeyser', 'shellsidearm'].includes(move.id)) {
					moveCount['Physical'] += 0.5;
					moveCount['Special'] += 0.5;
				} else if (move.id === 'naturepower') {
					moveCount['Special']++;
				} else if (['protect', 'detect', 'spikyshield', 'kingsshield'].includes(move.id)) {
					moveCount['Stall']++;
				} else if (move.id === 'wish') {
					moveCount['Restoration']++;
					moveCount['Stall']++;
					moveCount['Support']++;
				} else if (move.heal) {
					moveCount['Restoration']++;
					moveCount['Stall']++;
				} else if (move.target === 'self') {
					if (['agility', 'rockpolish', 'shellsmash', 'growth', 'workup'].includes(move.id)) {
						moveCount['PhysicalSetup']++;
						moveCount['SpecialSetup']++;
					} else if (['dragondance', 'swordsdance', 'coil', 'bulkup', 'curse', 'bellydrum'].includes(move.id)) {
						moveCount['PhysicalSetup']++;
					} else if (['nastyplot', 'tailglow', 'quiverdance', 'calmmind', 'geomancy'].includes(move.id)) {
						moveCount['SpecialSetup']++;
					}
					if (move.id === 'substitute') moveCount['Stall']++;
					moveCount['Setup']++;
				} else {
					if (['toxic', 'leechseed', 'willowisp'].includes(move.id)) {
						moveCount['Stall']++;
					}
					moveCount['Support']++;
				}
			} else if (['counter', 'endeavor', 'metalburst', 'mirrorcoat', 'rapidspin'].includes(move.id)) {
				moveCount['Support']++;
			} else if ([
				'nightshade', 'seismictoss', 'psywave', 'superfang', 'naturesmadness', 'foulplay', 'endeavor', 'finalgambit', 'bodypress',
			].includes(move.id)) {
				moveCount['Offense']++;
			} else if (move.id === 'fellstinger') {
				moveCount['PhysicalSetup']++;
				moveCount['Setup']++;
			} else {
				moveCount[move.category]++;
				moveCount['Offense']++;
				if (move.id === 'knockoff') {
					moveCount['Support']++;
				}
				if (['scald', 'voltswitch', 'uturn', 'flipturn'].includes(move.id)) {
					moveCount[move.category] -= 0.2;
				}
			}
		}
		if (hasMove['batonpass']) moveCount['Support'] += moveCount['Setup'];
		moveCount['PhysicalAttack'] = moveCount['Physical'];
		moveCount['Physical'] += moveCount['PhysicalSetup'];
		moveCount['SpecialAttack'] = moveCount['Special'];
		moveCount['Special'] += moveCount['SpecialSetup'];

		if (hasMove['dragondance'] || hasMove['quiverdance']) moveCount['Ultrafast'] = 1;

		let isFast = (stats.spe >= 80);
		let physicalBulk = (stats.hp + 75) * (stats.def + 87);
		let specialBulk = (stats.hp + 75) * (stats.spd + 87);

		if (hasMove['willowisp'] || hasMove['acidarmor'] || hasMove['irondefense'] || hasMove['cottonguard']) {
			physicalBulk *= 1.6;
			moveCount['PhysicalStall']++;
		} else if (hasMove['scald'] || hasMove['bulkup'] || hasMove['coil'] || hasMove['cosmicpower']) {
			physicalBulk *= 1.3;
			if (hasMove['scald']) { // partial stall goes in reverse
				moveCount['SpecialStall']++;
			} else {
				moveCount['PhysicalStall']++;
			}
		}
		if (abilityid === 'flamebody') physicalBulk *= 1.1;

		if (hasMove['calmmind'] || hasMove['quiverdance'] || hasMove['geomancy']) {
			specialBulk *= 1.3;
			moveCount['SpecialStall']++;
		}
		if (abilityid === 'sandstream' && species.types.includes('Rock')) {
			specialBulk *= 1.5;
		}

		if (hasMove['bellydrum']) {
			physicalBulk *= 0.6;
			specialBulk *= 0.6;
		}
		if (moveCount['Restoration']) {
			physicalBulk *= 1.5;
			specialBulk *= 1.5;
		} else if (hasMove['painsplit'] && hasMove['substitute']) {
			// SubSplit isn't generally a stall set
			moveCount['Stall']--;
		} else if (hasMove['painsplit'] || hasMove['rest']) {
			physicalBulk *= 1.4;
			specialBulk *= 1.4;
		}
		if ((hasMove['bodyslam'] || hasMove['thunder']) && abilityid === 'serenegrace' || hasMove['thunderwave']) {
			physicalBulk *= 1.1;
			specialBulk *= 1.1;
		}
		if ((hasMove['ironhead'] || hasMove['airslash']) && abilityid === 'serenegrace') {
			physicalBulk *= 1.1;
			specialBulk *= 1.1;
		}
		if (hasMove['gigadrain'] || hasMove['drainpunch'] || hasMove['hornleech']) {
			physicalBulk *= 1.15;
			specialBulk *= 1.15;
		}
		if (itemid === 'leftovers' || itemid === 'blacksludge') {
			physicalBulk *= 1 + 0.1 * (1 + moveCount['Stall'] / 1.5);
			specialBulk *= 1 + 0.1 * (1 + moveCount['Stall'] / 1.5);
		}
		if (hasMove['leechseed']) {
			physicalBulk *= 1 + 0.1 * (1 + moveCount['Stall'] / 1.5);
			specialBulk *= 1 + 0.1 * (1 + moveCount['Stall'] / 1.5);
		}
		if ((itemid === 'flameorb' || itemid === 'toxicorb') && abilityid !== 'magicguard') {
			if (itemid === 'toxicorb' && abilityid === 'poisonheal') {
				physicalBulk *= 1 + 0.1 * (2 + moveCount['Stall']);
				specialBulk *= 1 + 0.1 * (2 + moveCount['Stall']);
			} else {
				physicalBulk *= 0.8;
				specialBulk *= 0.8;
			}
		}
		if (itemid === 'lifeorb') {
			physicalBulk *= 0.7;
			specialBulk *= 0.7;
		}
		if (abilityid === 'multiscale' || abilityid === 'magicguard' || abilityid === 'regenerator') {
			physicalBulk *= 1.4;
			specialBulk *= 1.4;
		}
		if (itemid === 'eviolite') {
			physicalBulk *= 1.5;
			specialBulk *= 1.5;
		}
		if (itemid === 'assaultvest') {
			specialBulk *= 1.5;
		}

		let bulk = physicalBulk + specialBulk;
		if (bulk < 46000 && stats.spe >= 70) isFast = true;
		if (hasMove['trickroom']) isFast = false;
		moveCount['bulk'] = bulk;
		moveCount['physicalBulk'] = physicalBulk;
		moveCount['specialBulk'] = specialBulk;

		if (
			hasMove['agility'] || hasMove['dragondance'] || hasMove['quiverdance'] ||
			hasMove['rockpolish'] || hasMove['shellsmash'] || hasMove['flamecharge']
		) {
			isFast = true;
		} else if (abilityid === 'unburden' || abilityid === 'speedboost' || abilityid === 'motordrive') {
			isFast = true;
			moveCount['Ultrafast'] = 1;
		} else if (abilityid === 'chlorophyll' || abilityid === 'swiftswim' || abilityid === 'sandrush') {
			isFast = true;
			moveCount['Ultrafast'] = 2;
		} else if (itemid === 'salacberry') {
			isFast = true;
		}
		const ultrafast = hasMove['agility'] || hasMove['shellsmash'] ||
			hasMove['autotomize'] || hasMove['shiftgear'] || hasMove['rockpolish'];
		if (ultrafast) {
			moveCount['Ultrafast'] = 2;
		}
		moveCount['Fast'] = isFast ? 1 : 0;

		this.moveCount = moveCount;
		this.hasMove = hasMove;

		if (species.id === 'ditto') return abilityid === 'imposter' ? 'Physically Defensive' : 'Fast Bulky Support';
		if (species.id === 'shedinja') return 'Fast Physical Sweeper';

		if (itemid === 'choiceband' && moveCount['PhysicalAttack'] >= 2) {
			if (!isFast) return 'Bulky Band';
			return 'Fast Band';
		} else if (itemid === 'choicespecs' && moveCount['SpecialAttack'] >= 2) {
			if (!isFast) return 'Bulky Specs';
			return 'Fast Specs';
		} else if (itemid === 'choicescarf') {
			if (moveCount['PhysicalAttack'] === 0) return 'Special Scarf';
			if (moveCount['SpecialAttack'] === 0) return 'Physical Scarf';
			if (moveCount['PhysicalAttack'] > moveCount['SpecialAttack']) return 'Physical Biased Mixed Scarf';
			if (moveCount['PhysicalAttack'] < moveCount['SpecialAttack']) return 'Special Biased Mixed Scarf';
			if (stats.atk < stats.spa) return 'Special Biased Mixed Scarf';
			return 'Physical Biased Mixed Scarf';
		}

		if (species.id === 'unown') return 'Fast Special Sweeper';

		if (moveCount['PhysicalStall'] && moveCount['Restoration']) {
			if (stats.spe > 110 && abilityid !== 'prankster') return 'Fast Bulky Support';
			return 'Specially Defensive';
		}
		if (moveCount['SpecialStall'] && moveCount['Restoration'] && itemid !== 'lifeorb') {
			if (stats.spe > 110 && abilityid !== 'prankster') return 'Fast Bulky Support';
			return 'Physically Defensive';
		}

		let offenseBias: 'Physical' | 'Special' = 'Physical';
		if (stats.spa > stats.atk && moveCount['Special'] > 1) offenseBias = 'Special';
		else if (stats.atk > stats.spa && moveCount['Physical'] > 1) offenseBias = 'Physical';
		else if (moveCount['Special'] > moveCount['Physical']) offenseBias = 'Special';

		if (moveCount['Stall'] + moveCount['Support'] / 2 <= 2 && bulk < 135000 && moveCount[offenseBias] >= 1.5) {
			if (isFast) {
				if (bulk > 80000 && !moveCount['Ultrafast']) return 'Bulky ' + offenseBias + ' Sweeper';
				return 'Fast ' + offenseBias + ' Sweeper';
			} else {
				if (moveCount[offenseBias] >= 3 || moveCount['Stall'] <= 0) {
					return 'Bulky ' + offenseBias + ' Sweeper';
				}
			}
		}

		if (isFast && abilityid !== 'prankster') {
			if (stats.spe > 100 || bulk < 55000 || moveCount['Ultrafast']) {
				return 'Fast Bulky Support';
			}
		}
		if (moveCount['SpecialStall']) return 'Physically Defensive';
		if (moveCount['PhysicalStall']) return 'Specially Defensive';
		if (species.id === 'blissey' || species.id === 'chansey') return 'Physically Defensive';
		if (specialBulk >= physicalBulk) return 'Specially Defensive';
		return 'Physically Defensive';
	}
	ensureMinEVs(evs: Dex.StatsTable, stat: Dex.StatName, min: number, evTotal: number) {
		if (!evs[stat]) evs[stat] = 0;
		let diff = min - evs[stat];
		if (diff <= 0) return evTotal;
		if (evTotal <= 504) {
			let change = Math.min(508 - evTotal, diff);
			evTotal += change;
			evs[stat] += change;
			diff -= change;
		}
		if (diff <= 0) return evTotal;
		let evPriority = { def: 1, spd: 1, hp: 1, atk: 1, spa: 1, spe: 1 };
		let prioStat: Dex.StatName;
		for (prioStat in evPriority) {
			if (prioStat === stat) continue;
			if (evs[prioStat] && evs[prioStat] > 128) {
				evs[prioStat] -= diff;
				evs[stat] += diff;
				return evTotal;
			}
		}
		return evTotal; // can't do it :(
	}
	ensureMaxEVs(evs: Dex.StatsTable, stat: Dex.StatName, min: number, evTotal: number) {
		if (!evs[stat]) evs[stat] = 0;
		let diff = evs[stat] - min;
		if (diff <= 0) return evTotal;
		evs[stat] -= diff;
		evTotal -= diff;
		return evTotal; // can't do it :(
	}
	guessEVs(
		set: Dex.PokemonSet, role: string
	): Partial<Dex.StatsTable> & { plusStat?: Dex.StatNameExceptHP, minusStat?: Dex.StatNameExceptHP } {
		if (!set) return {};
		if (role === '?') return {};
		let species = this.dex.species.get(set.species || set.name!);
		let stats = this.getStats(species, set.fusion);

		let hasMove = this.hasMove;
		let moveCount = this.moveCount;

		let evs: Dex.StatsTable & { plusStat?: Dex.StatNameExceptHP, minusStat?: Dex.StatNameExceptHP } = {
			hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0,
		};
		let plusStat: Dex.StatNameExceptHP;
		let minusStat: Dex.StatNameExceptHP | undefined = undefined;

		let statChart: { [role: string]: [Dex.StatNameExceptHP, Dex.StatName] } = {
			'Bulky Band': ['atk', 'hp'],
			'Fast Band': ['spe', 'atk'],
			'Bulky Specs': ['spa', 'hp'],
			'Fast Specs': ['spe', 'spa'],
			'Physical Scarf': ['spe', 'atk'],
			'Special Scarf': ['spe', 'spa'],
			'Physical Biased Mixed Scarf': ['spe', 'atk'],
			'Special Biased Mixed Scarf': ['spe', 'spa'],
			'Fast Physical Sweeper': ['spe', 'atk'],
			'Fast Special Sweeper': ['spe', 'spa'],
			'Bulky Physical Sweeper': ['atk', 'hp'],
			'Bulky Special Sweeper': ['spa', 'hp'],
			'Fast Bulky Support': ['spe', 'hp'],
			'Physically Defensive': ['def', 'hp'],
			'Specially Defensive': ['spd', 'hp'],
		};

		plusStat = statChart[role][0];
		if (role === 'Fast Bulky Support') moveCount['Ultrafast'] = 0;
		if (plusStat === 'spe' && moveCount['Ultrafast']) {
			if (statChart[role][1] === 'atk' || statChart[role][1] === 'spa') {
				plusStat = statChart[role][1];
			} else if (moveCount['Physical'] >= 3) {
				plusStat = 'atk';
			} else if (stats.spd > stats.def) {
				plusStat = 'spd';
			} else {
				plusStat = 'def';
			}
		}

		if (this.supportsAVs) {
			// Let's Go, AVs enabled
			evs = { hp: 200, atk: 200, def: 200, spa: 200, spd: 200, spe: 200 };
			if (!moveCount['PhysicalAttack']) evs.atk = 0;
			if (!moveCount['SpecialAttack']) evs.spa = 0;
			if (hasMove['gyroball'] || hasMove['trickroom']) evs.spe = 0;
		} else if (!this.supportsEVs && !this.useStatPoints) {
			// Let's Go, AVs disabled
			// no change
		} else if (this.ignoreEVLimits) {
			// Gen 1-2, hackable EVs (like Hackmons)
			evs = { hp: 252, atk: 252, def: 252, spa: 252, spd: 252, spe: 252 };
			if (!moveCount['PhysicalAttack']) evs.atk = 0;
			if (!moveCount['SpecialAttack'] && this.dex.gen > 1) evs.spa = 0;
			if (hasMove['gyroball'] || hasMove['trickroom']) evs.spe = 0;
			if (this.dex.gen === 1) evs.spd = 0;
			if (this.dex.gen < 3) return evs;
		} else {
			// Normal Gen 3-7
			if (!statChart[role]) return {};

			let evTotal = 0;

			const maxPoints = !this.useStatPoints ? 252 : 32;
			const totalPoints = !this.useStatPoints ? 508 : 66;
			let primaryStat = statChart[role][0];
			let stat = this.getStat(primaryStat, set, maxPoints, plusStat === primaryStat ? 1.1 : 1.0);
			let ev = !this.useStatPoints ? 252 : 32;
			const step = !this.useStatPoints ? 4 : 1;
			while (ev > 0 && stat <= this.getStat(primaryStat, set, ev - step, plusStat === primaryStat ? 1.1 : 1.0)) ev -= step;

			evs[primaryStat] = ev;
			evTotal += ev;

			let secondaryStat: Dex.StatName | null = statChart[role][1];
			if (secondaryStat === 'hp' && set.level && set.level < 20) secondaryStat = 'spd';
			stat = this.getStat(secondaryStat, set, maxPoints, plusStat === secondaryStat ? 1.1 : 1.0);
			ev = !this.useStatPoints ? 252 : 32;
			while (ev > 0 && stat <= this.getStat(secondaryStat, set, ev - step, plusStat === secondaryStat ? 1.1 : 1.0)) {
				ev -= step;
			}
			evs[secondaryStat] = ev;
			evTotal += ev;

			if (this.supportsEVs) {
				if (species.id === 'tentacruel') {
					evTotal = this.ensureMinEVs(evs, 'spe', 16, evTotal);
				} else if (species.id === 'skarmory') {
					evTotal = this.ensureMinEVs(evs, 'spe', 24, evTotal);
				} else if (species.id === 'jirachi') {
					evTotal = this.ensureMinEVs(evs, 'spe', 32, evTotal);
				} else if (species.id === 'celebi') {
					evTotal = this.ensureMinEVs(evs, 'spe', 36, evTotal);
				} else if (species.id === 'volcarona') {
					evTotal = this.ensureMinEVs(evs, 'spe', 52, evTotal);
				} else if (species.id === 'gliscor') {
					evTotal = this.ensureMinEVs(evs, 'spe', 72, evTotal);
				} else if (species.id === 'dragonite' && evs['hp']) {
					evTotal = this.ensureMaxEVs(evs, 'spe', 220, evTotal);
				}
			}

			let SRweaknesses = ['Fire', 'Flying', 'Bug', 'Ice'];
			let SRresistances = ['Ground', 'Steel', 'Fighting'];
			let SRweak = 0;
			if (set.ability !== 'Magic Guard' && set.ability !== 'Mountaineer') {
				if (SRweaknesses.includes(species.types[0])) {
					SRweak++;
				} else if (SRresistances.includes(species.types[0])) {
					SRweak--;
				}
				if (SRweaknesses.includes(species.types[1])) {
					SRweak++;
				} else if (SRresistances.includes(species.types[1])) {
					SRweak--;
				}
			}
			const ensureHPDivisibility = (currentEVTotal: number) => {
				let hpDivisibility = 0;
				let hpShouldBeDivisible = false;
				let hp = evs['hp'] || 0;
				let hpStat = this.getStat('hp', set, hp, 1);
				if ((set.item === 'Leftovers' || set.item === 'Black Sludge') && hasMove['substitute'] && hpStat !== 404) {
					hpDivisibility = 4;
				} else if (set.item === 'Leftovers' || set.item === 'Black Sludge') {
					hpDivisibility = 0;
				} else if (hasMove['bellydrum'] && (set.item || '').endsWith('Berry')) {
					hpDivisibility = 2;
					hpShouldBeDivisible = true;
				} else if (hasMove['substitute'] && (set.item || '').endsWith('Berry')) {
					hpDivisibility = 4;
					hpShouldBeDivisible = true;
				} else if (SRweak >= 2 || hasMove['bellydrum']) {
					hpDivisibility = 2;
				} else if (SRweak >= 1 || hasMove['substitute'] || hasMove['transform']) {
					hpDivisibility = 4;
				} else if (set.ability !== 'Magic Guard') {
					hpDivisibility = 8;
				}

				if (hpDivisibility) {
					while (hp < maxPoints && currentEVTotal < totalPoints && !(hpStat % hpDivisibility) !== hpShouldBeDivisible) {
						hp += step;
						hpStat = this.getStat('hp', set, hp, 1);
						currentEVTotal += step;
					}
					while (hp > 0 && !(hpStat % hpDivisibility) !== hpShouldBeDivisible) {
						hp -= step;
						hpStat = this.getStat('hp', set, hp, 1);
						currentEVTotal -= step;
					}
					while (hp > 0 && hpStat === this.getStat('hp', set, hp - step, 1)) {
						hp -= step;
						currentEVTotal -= step;
					}
					if (hp || evs['hp']) evs['hp'] = hp;
				}
				return currentEVTotal;
			};
			evTotal = ensureHPDivisibility(evTotal);
			let hpSelected = false;
			while (evTotal < totalPoints) {
				const evTotalBefore = evTotal;
				secondaryStat = null;
				if (!evs['atk'] && moveCount['PhysicalAttack'] >= 1) {
					secondaryStat = 'atk';
				} else if (!evs['spa'] && moveCount['SpecialAttack'] >= 1) {
					secondaryStat = 'spa';
				} else if (!evs['hp'] && stats.hp > 1 && !hpSelected) {
					secondaryStat = 'hp';
				} else if (!evs['spd'] && stats.hp > 1) {
					secondaryStat = 'spd';
				} else if (!evs['def'] && stats.hp > 1) {
					secondaryStat = 'def';
				} else if (!evs['spe']) {
					secondaryStat = 'spe';
				}
				if (!secondaryStat) break;

				ev = Math.min(totalPoints - evTotal, maxPoints);
				stat = this.getStat(secondaryStat, set, ev);
				while (ev > 0 && stat === this.getStat(secondaryStat, set, ev - step)) ev -= step;
				if (ev) evs[secondaryStat] = ev;
				evTotal += ev;

				if (secondaryStat === 'hp') {
					hpSelected = true;
					evTotal = ensureHPDivisibility(evTotal);
					continue;
				}
				if (evTotal === evTotalBefore) break;
			}
		}

		if (hasMove['gyroball'] || hasMove['trickroom']) {
			minusStat = 'spe';
		} else if (!moveCount['PhysicalAttack']) {
			minusStat = 'atk';
		} else if (moveCount['SpecialAttack'] < 1 && !evs['spa']) {
			if (moveCount['SpecialAttack'] < moveCount['PhysicalAttack']) {
				minusStat = 'spa';
			} else if (!evs['atk']) {
				minusStat = 'atk';
			}
		} else if (moveCount['PhysicalAttack'] < 1 && !evs['atk']) {
			minusStat = 'atk';
		} else if (stats.def > stats.spe && stats.spd > stats.spe && !evs['spe']) {
			minusStat = 'spe';
		} else if (plusStat === 'def' || plusStat === 'spd') {
			// defensive set, don't sacrifice the other defensive stat
			// physical moves are frequently run for utility rather than damage
			minusStat = evs['atk'] && !evs['spe'] ? 'spe' : 'atk';
		} else if (stats.def > stats.spd) {
			minusStat = 'spd';
		} else {
			minusStat = 'def';
		}

		if (!minusStat || plusStat === minusStat) {
			minusStat = (plusStat === 'spe' ? 'spd' : 'spe');
		}

		evs.plusStat = plusStat;
		evs.minusStat = minusStat;

		return evs;
	}

	getStat(stat: Dex.StatName, set: Dex.PokemonSet, evOverride?: number, natureOverride?: number) {
		let species = this.dex.species.get(set.species);
		if (!species.exists) return 0;

		let level = set.level || 100;

		let baseStat = this.getStats(species, set.fusion)[stat];

		let iv = set.ivs?.[stat];
		if (typeof iv !== 'number') iv = 31;
		if (this.dex.gen <= 2) iv &= 30;

		let ev = set.evs?.[stat];
		if (typeof ev !== 'number') ev = (this.dex.gen > 2 ? 0 : 252);
		if (evOverride !== undefined) ev = evOverride;

		if (stat === 'hp') {
			if (baseStat === 1) return 1;
			if (this.useStatPoints) return baseStat + ev + 75;
			if (this.supportsAVs) return ~~(~~(2 * baseStat + iv + 100) * level / 100 + 10) + (ev || 0);
			return ~~(~~(2 * baseStat + iv + ~~(ev / 4) + 100) * level / 100 + 10);
		}
		let val = ~~(~~(2 * baseStat + iv + ~~(ev / 4)) * level / 100 + 5);
		if (this.useStatPoints) {
			val = baseStat + ev + 20;
		} else if (!this.supportsEVs) {
			val = ~~(~~(2 * baseStat + iv) * level / 100 + 5);
		}
		if (natureOverride) {
			val *= natureOverride;
		} else if (BattleNatures[set.nature!]?.plus === stat) {
			val *= 1.1;
		} else if (BattleNatures[set.nature!]?.minus === stat) {
			val *= 0.9;
		}
		if (this.supportsAVs) {
			let friendshipValue = ~~((70 / 255 / 10 + 1) * 100);
			val = ~~(val) * friendshipValue / 100 + (ev || 0);
		}
		return ~~(val);
	}

	getStats(species: Dex.Species, fusion?: string) {
		let stats = { ...species.baseStats };

		const fusionSpecies = this.dex.species.get(fusion || '');
		if (fusionSpecies.exists) {
			for (const stat in stats) {
				if (stat === 'hp' || stat === 'spa' || stat === 'spd') stats[stat] = Math.floor((species.baseStats[stat] * 2 / 3) + (fusionSpecies.baseStats[stat] * 1 / 3));
				if (stat === 'atk' || stat === 'def' || stat === 'spe') stats[stat] = Math.floor((species.baseStats[stat] * 1 / 3) + (fusionSpecies.baseStats[stat] * 2 / 3));
			}
		}

		return stats;
	}
}

export function BattleStatOptimizer(set: Dex.PokemonSet, formatid: ID) {
	if (!set.evs) return null;

	const dex = Dex.mod(formatid.slice(0, 4) as ID);
	const ignoreEVLimits = (
		dex.gen < 3 ||
		((formatid.endsWith('hackmons') || formatid.endsWith('bh')) && dex.gen !== 6) ||
		formatid.includes('metronomebattle') || formatid.endsWith('norestrictions')
	);
	const useStatPoints = formatid.includes('champions');
	const supportsEVs = !formatid.includes('letsgo') && !useStatPoints;
	if (!(useStatPoints || supportsEVs) || ignoreEVLimits) return null;

	const species = dex.species.get(set.species);
	const stats = new BattleStatGuesser(formatid).getStats(species, set.fusion);
	const level = set.level || 100;
	const getStat = (stat: Dex.StatNameExceptHP, ev: number, nature: Dex.Nature, statPoints: boolean) => {
		const baseStat = stats[stat];
		const iv = set.ivs?.[stat] || 31;
		let val = ~~(~~(2 * baseStat + iv + ~~(ev / 4)) * level / 100 + 5);
		if (statPoints) val = baseStat + ev + 20;
		if (nature.plus === stat) {
			val *= 1.1;
		} else if (nature.minus === stat) {
			val *= 0.9;
		}
		return ~~(val);
	};

	const origNature = BattleNatures[set.nature!] ?? BattleNatures['Serious'];
	const origStats = {
		// no need to calculate hp
		atk: getStat('atk', set.evs.atk || 0, origNature, useStatPoints),
		def: getStat('def', set.evs.def || 0, origNature, useStatPoints),
		spa: getStat('spa', set.evs.spa || 0, origNature, useStatPoints),
		spd: getStat('spd', set.evs.spd || 0, origNature, useStatPoints),
		spe: getStat('spe', set.evs.spe || 0, origNature, useStatPoints),
	};
	const getMinEVs = (stat: Dex.StatNameExceptHP, nature: Dex.Nature, statPoints: boolean) => {
		let ev = 0;
		const step = statPoints ? 1 : 4;
		while (getStat(stat, ev, nature, statPoints) < origStats[stat]) {
			ev += step;
		}
		return ev;
	};

	const origSpread = { evs: set.evs, ...origNature };
	let origLeftoverEVs = useStatPoints ? 66 : 508;
	for (const stat of Dex.statNames) {
		origLeftoverEVs -= origSpread.evs?.[stat] || 0;
	}
	// Only check for optimizations if EVs are completed
	if (origLeftoverEVs > (useStatPoints ? 2 : 4)) return null;

	// Can't move the plus if it boosts its stat past normal EV limit
	const plusTooHigh = origNature.plus &&
		getStat(origNature.plus, (useStatPoints ? 32 : 252), {}, useStatPoints) < origStats[origNature.plus];
	// Can't move the minus if there's no investment in its stat to redistribute
	const minusTooLow = origNature.minus && !origSpread.evs?.[origNature.minus];
	// If we can't move either of them, do nothing
	if (plusTooHigh && minusTooLow) return null;

	let bestPlus = origNature.plus;
	let bestPlusMinEVs = bestPlus && origSpread.evs[bestPlus];
	let bestMinus = origNature.minus || 'atk';
	let bestMinusMinEVs = origSpread.evs[bestMinus];
	let savedEVs = 0;

	// Try and move the minus first, as figuring out where the plus should go is harder if the minus hasn't been placed
	if (!minusTooLow) {
		for (const stat of Dex.statNamesExceptHP) {
			if (origStats[stat] < origStats[bestMinus]) {
				const minEVs = getMinEVs(stat, { minus: stat }, useStatPoints);
				if (minEVs > (useStatPoints ? 32 : 252)) continue;
				// This number can go negative at this point, but we'll make up for it later (and check to make sure)
				savedEVs = (origSpread.evs[stat] || 0) - minEVs;
				if (origNature.minus) {
					savedEVs += (origSpread.evs[origNature.minus] || 0) - getMinEVs(origNature.minus, { minus: stat }, useStatPoints);
				}
				bestMinus = stat;
				bestMinusMinEVs = minEVs;
			}
		}
	}
	if (!plusTooHigh) {
		for (const stat of Dex.statNamesExceptHP) {
			// Don't move the plus to an uninvested stat
			if (stat !== origNature.plus && origSpread.evs[stat] && stat !== bestMinus) {
				const minEVs = getMinEVs(stat, { plus: stat }, useStatPoints);
				let plusEVsSaved = (origNature.minus === stat ?
					getMinEVs(stat, {}, useStatPoints) : origSpread.evs[stat] || 0) - minEVs;
				if (bestPlus && bestPlus !== bestMinus) {
					plusEVsSaved += bestPlusMinEVs! - getMinEVs(bestPlus, { plus: stat, minus: bestMinus }, useStatPoints);
				}
				if (plusEVsSaved > 0 && savedEVs + plusEVsSaved > 0) {
					savedEVs += plusEVsSaved;
					bestPlus = stat;
					bestPlusMinEVs = minEVs;
				} else if (plusEVsSaved === 0 && (bestPlus || savedEVs > 0) || plusEVsSaved > 0 && savedEVs + plusEVsSaved === 0) {
					if (!bestPlus ||
						getStat(
							stat, getMinEVs(stat, { plus: stat }, useStatPoints), { plus: stat }, useStatPoints
						) > origStats[stat]) {
						savedEVs += plusEVsSaved;
						bestPlus = stat;
						bestPlusMinEVs = minEVs;
					}
				}
			}
		}
	}

	if (bestPlus && savedEVs >= 0) {
		const newSpread: {
			evs: Partial<Dex.StatsTable>,
			plus?: Dex.StatNameExceptHP,
			minus?: Dex.StatNameExceptHP,
		} = { evs: { ...origSpread.evs }, plus: bestPlus, minus: bestMinus };
		if (bestPlus !== origNature.plus || bestMinus !== origNature.minus) {
			newSpread.evs[bestPlus] = bestPlusMinEVs!;
			newSpread.evs[bestMinus] = bestMinusMinEVs!;
			if (origNature.plus && origNature.plus !== bestPlus && origNature.plus !== bestMinus) {
				newSpread.evs[origNature.plus] = getMinEVs(origNature.plus, newSpread, useStatPoints);
			}
			if (origNature.minus && origNature.minus !== bestPlus && origNature.minus !== bestMinus) {
				newSpread.evs[origNature.minus] = getMinEVs(origNature.minus, newSpread, useStatPoints);
			}
			for (const stat of Dex.statNames) {
				if (!newSpread.evs[stat]) delete newSpread.evs[stat];
			}
			return { ...newSpread, savedEVs };
		} else if (!plusTooHigh && !minusTooLow) {
			if (Math.floor(
				getStat(bestPlus, bestMinusMinEVs!, newSpread, useStatPoints) / 11
			) <= Math.ceil(origStats[bestMinus] / 9)) {
				// We're not gaining more points from our plus than we're losing to our minus
				// So a neutral nature would be better
				delete newSpread.plus;
				delete newSpread.minus;
				newSpread.evs[origNature.plus] = getMinEVs(origNature.plus, newSpread, useStatPoints);
				newSpread.evs[origNature.minus] = getMinEVs(origNature.minus, newSpread, useStatPoints);
				savedEVs += (origSpread.evs[origNature.plus] || 0) - newSpread.evs[origNature.plus]!;
				savedEVs += (origSpread.evs[origNature.minus] || 0) - newSpread.evs[origNature.minus]!;
				if (savedEVs < 0) return null;
				for (const stat of Dex.statNames) {
					if (!newSpread.evs[stat]) delete newSpread.evs[stat];
				}
				return { ...newSpread, savedEVs };
			}
		}
	}

	return null;
}

declare const require: any;
declare const global: any;
if (typeof require === 'function') {
	// in Node
	global.BattleStatGuesser = BattleStatGuesser;
	global.BattleStatOptimizer = BattleStatOptimizer;
}
