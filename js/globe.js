/* D3 renders geography only; app.js owns the selected country, details and URL. */
(function () {
  'use strict';
  window.CountryGlobe = {
    mount(countries, onSelect) {
      const host = document.querySelector('#globe-host');
      const fallback = document.querySelector('#globe-fallback');
      const controls = document.querySelector('#globe-controls');
      const status = document.querySelector('#globe-status');
      const retry = document.querySelector('#retry-globe');
      const hover = document.querySelector('#globe-country-label');
      let selected = null;
      let entries, svg, projection, path, shapes, markers, sphere, graticule, outline;
      let zoom = 1;
      let loading = false;
      const size = 440;
      const baseScale = 207;
      const initialRotation = [-15, -45, 0];

      function label(entry) {
        return entry.country ? `${entry.country.name} · ${entry.country.banYear}`
          : `${entry.feature.properties.name} · Not in this dataset`;
      }

      function announce() {
        status.textContent = selected
          ? `Selected: ${selected.name} · ${selected.banYear}. Drag to explore, or use the controls.`
          : 'Drag to explore. Choose a colored country, or search by name.';
      }

      function isVisible(point) {
        return window.d3.geoDistance(point, projection.invert([size / 2, size / 2])) < Math.asin(1 / zoom) - 0.02;
      }

      function draw() {
        entries.forEach(entry => { entry.screenPath = path(entry.feature); });
        sphere.attr('d', path);
        graticule.attr('d', path);
        shapes.attr('d', d => d.screenPath)
          .attr('tabindex', d => d.country && !d.small && d.screenPath ? 0 : -1)
          .attr('aria-hidden', d => d.country && !d.small && d.screenPath ? null : 'true')
          .attr('aria-pressed', d => d.country && !d.small ? String(d.country.id === selected?.id) : null)
          .classed('is-selected', d => !!selected && d.country?.id === selected.id);
        markers.attr('transform', d => `translate(${projection(d.center).join(',')})`)
          .attr('display', d => isVisible(d.center) ? null : 'none')
          .attr('tabindex', d => isVisible(d.center) ? 0 : -1)
          .attr('aria-hidden', d => isVisible(d.center) ? null : 'true')
          .attr('aria-pressed', d => String(d.country.id === selected?.id))
          .classed('is-selected', d => d.country.id === selected?.id);
        // Target diameter remains at least 24 CSS pixels when the SVG shrinks.
        markers.select('.globe-marker__target').attr('r', Math.max(14, 12 * size / host.clientWidth));
        const chosen = selected ? entries.find(d => d.country?.id === selected.id) : null;
        outline.attr('d', chosen?.screenPath || null);
        document.querySelector('[data-globe-action="zoom-in"]').disabled = zoom >= 2;
        document.querySelector('[data-globe-action="zoom-out"]').disabled = zoom <= 1;
        host.dataset.zoom = zoom.toFixed(2);
        host.dataset.rotation = projection.rotate().slice(0, 2).map(n => n.toFixed(2)).join(',');
        const focused = document.activeElement;
        if (svg.node().contains(focused) && focused !== svg.node() && focused.getAttribute('tabindex') === '-1') {
          svg.node().focus({ preventScroll:true });
        }
      }

      function centerSelection() {
        const entry = selected ? entries.find(d => d.country?.id === selected.id) : null;
        if (entry) projection.rotate([-entry.center[0], -entry.center[1], 0]);
      }

      function setSelectedCountry(country) {
        selected = country;
        host.dataset.selectedCountry = country?.id || '';
        if (!svg) return;
        centerSelection();
        draw();
        announce();
        hover.textContent = country ? `${country.name} · ${country.banYear}` : 'Explore the country timeline';
      }

      function action(name) {
        if (!svg) return;
        const rotation = projection.rotate();
        if (name === 'left') rotation[0] -= 15;
        if (name === 'right') rotation[0] += 15;
        if (name === 'up') rotation[1] = Math.min(85, rotation[1] + 15);
        if (name === 'down') rotation[1] = Math.max(-85, rotation[1] - 15);
        projection.rotate(rotation);
        if (name === 'zoom-in') zoom = Math.min(2, zoom + 0.25);
        if (name === 'zoom-out') zoom = Math.max(1, zoom - 0.25);
        if (name === 'reset') { zoom = 1; projection.rotate(initialRotation); }
        // Keep a circular viewport while zooming. Clip geometry and keyboard targets
        // to the same visible spherical cap, rather than leaving off-screen buttons.
        projection.scale(baseScale * zoom).clipAngle(Math.asin(1 / zoom) * 180 / Math.PI);
        draw();
        status.textContent = `${name === 'reset' ? 'Europe view restored' : 'Globe view updated'}. Zoom ${Math.round(zoom * 100)}%. ${selected ? `Selected: ${selected.name}.` : ''}`;
      }

      function choose(event, entry) {
        if (!entry.country || event.defaultPrevented) return;
        onSelect(entry.country);
      }

      function bindCountries(selection) {
        selection.on('click', choose)
          .on('keydown', (event, entry) => {
            if (event.key === 'Enter' || event.key === ' ') { choose(event, entry); event.preventDefault(); event.stopPropagation(); }
          })
          .on('pointerenter focus', (_event, entry) => { hover.textContent = label(entry); })
          .on('pointerleave blur', () => { hover.textContent = selected ? `${selected.name} · ${selected.banYear}` : 'Explore the country timeline'; });
        selection.append('title').text(label);
      }

      async function load() {
        if (loading) return;
        const retryRequested = document.activeElement === retry;
        loading = true;
        retry.hidden = true;
        host.setAttribute('aria-busy', 'true');
        document.body.dataset.globeState = 'loading';
        status.textContent = 'Loading the interactive globe… Country search and details remain available.';
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 15000);
        try {
          const d3 = window.d3;
          if (!d3 || !window.topojson || !window.GlobeModel) throw new Error('A local map library is unavailable.');
          const topology = await window.DashboardData.load('world', { signal:controller.signal });
          if (topology.type !== 'Topology' || topology.objects?.countries?.type !== 'GeometryCollection') throw new Error('Invalid map file.');
          entries = window.GlobeModel.joinCountries(window.topojson.feature(topology, topology.objects.countries).features, countries);
          const colors = window.GlobeModel.YEAR_BINS.map((_bin, i) => getComputedStyle(document.documentElement).getPropertyValue(`--color-data-${i + 1}`).trim());
          entries.forEach(entry => {
            // Use the largest polygon to center mainland countries, rather than overseas islands.
            const geometry = entry.feature.geometry;
            const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates.map(coordinates => ({ type:'Polygon', coordinates })) : [geometry];
            const mainland = polygons.reduce((largest, polygon) => d3.geoArea(polygon) > d3.geoArea(largest) ? polygon : largest);
            entry.center = d3.geoCentroid(mainland);
            entry.small = !!entry.country && d3.geoArea(mainland) < 0.00015;
            entry.color = entry.country ? colors[window.GlobeModel.yearBin(entry.country.banYear)] : 'var(--color-border)';
          });
          projection = d3.geoOrthographic().translate([size / 2, size / 2]).scale(baseScale).rotate(initialRotation).clipAngle(90).precision(0.3);
          path = d3.geoPath(projection).digits(1);
          svg = d3.create('svg').attr('id', 'interactive-globe').attr('class', 'interactive-globe')
            .attr('viewBox', `0 0 ${size} ${size}`).attr('role', 'group').attr('tabindex', 0)
            .attr('aria-label', 'Interactive world globe').attr('aria-describedby', 'globe-help globe-status');
          svg.append('title').text('Country timeline on a rotatable globe');
          sphere = svg.append('path').datum({ type:'Sphere' }).attr('class', 'globe-ocean');
          graticule = svg.append('path').datum(d3.geoGraticule10()).attr('class', 'globe-graticule').attr('pointer-events', 'none');
          shapes = svg.append('g').selectAll('path').data(entries).join('path')
            .attr('class', d => `globe-country${d.country ? ' globe-country--recorded' : ''}`)
            .attr('fill', d => d.color).attr('data-country', d => d.country?.id || null)
            .attr('data-year', d => d.country?.banYear || null)
            .attr('role', d => d.country && !d.small ? 'button' : null)
            .attr('aria-label', d => `${label(d)}${d.country ? '. Read country details.' : ''}`);
          bindCountries(shapes);
          outline = svg.append('path').attr('class', 'globe-selected-outline').attr('pointer-events', 'none').attr('aria-hidden', 'true');
          markers = svg.append('g').selectAll('g').data(entries.filter(d => d.small)).join('g')
            .attr('class', 'globe-marker').attr('role', 'button').attr('data-marker-country', d => d.country.id)
            .attr('aria-label', d => `${label(d)}. Small-country marker. Read country details.`);
          markers.append('circle').attr('class', 'globe-marker__target').attr('fill', 'transparent');
          markers.append('circle').attr('class', 'globe-marker__dot').attr('r', 4).attr('fill', d => d.color);
          bindCountries(markers);
          const keyActions = { ArrowLeft:'left', ArrowRight:'right', ArrowUp:'up', ArrowDown:'down', '+':'zoom-in', '=':'zoom-in', '-':'zoom-out', Home:'reset' };
          svg.on('keydown', event => { if (keyActions[event.key]) { event.preventDefault(); action(keyActions[event.key]); } });
          svg.call(d3.drag().container(() => svg.node()).clickDistance(5)
            .on('start', () => svg.classed('is-dragging', true))
            .on('drag', event => {
              const rotation = projection.rotate();
              projection.rotate([rotation[0] + event.dx * 0.35 / zoom, Math.max(-85, Math.min(85, rotation[1] - event.dy * 0.35 / zoom)), 0]);
              draw();
            })
            .on('end', () => svg.classed('is-dragging', false)));
          host.append(svg.node());
          fallback.hidden = true;
          controls.hidden = false;
          controls.querySelectorAll('button').forEach(button => { button.disabled = false; });
          centerSelection();
          draw();
          announce();
          hover.textContent = selected ? `${selected.name} · ${selected.banYear}` : 'Explore the country timeline';
          document.body.dataset.globeState = 'ready';
        } catch (error) {
          svg?.remove();
          svg = null;
          controls.hidden = true;
          fallback.hidden = false;
          status.textContent = 'The interactive globe is unavailable. The image is a design preview; use country search or the list for the reviewed records. You can retry the map.';
          retry.hidden = false;
          document.body.dataset.globeState = 'error';
        } finally {
          clearTimeout(timeout);
          host.setAttribute('aria-busy', 'false');
          loading = false;
          if (retryRequested && [document.body, retry].includes(document.activeElement)) {
            (svg ? svg.node() : retry).focus();
          }
        }
      }

      controls.addEventListener('click', event => {
        const button = event.target.closest('[data-globe-action]');
        if (button && !button.disabled) action(button.dataset.globeAction);
      });
      retry.addEventListener('click', () => {
        // Reload if a library failed; only retry geography if the libraries are present.
        if (!window.d3 || !window.topojson || !window.GlobeModel) location.reload();
        else load();
      });
      new ResizeObserver(() => { if (svg) draw(); }).observe(host);
      load();
      return { setSelectedCountry };
    }
  };
})();
