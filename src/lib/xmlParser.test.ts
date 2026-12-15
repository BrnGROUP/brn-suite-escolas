import { describe, it, expect } from 'vitest';
import { parseInvoiceXML } from './xmlParser';
import { calcItemTotal, roundCurrency, sumItemTotals } from './printUtils';

describe('xmlParser', () => {
  it('should successfully parse valid NF-e XML with product items', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <nfeProc xmlns="http://www.portalfiscal.inf.br/nfe">
        <NFe>
          <infNFe>
            <det nItem="1">
              <prod>
                <xProd>Papel Sulfite A4</xProd>
                <qCom>10.0000</qCom>
                <uCom>CX</uCom>
                <vUnCom>25.5000</vUnCom>
              </prod>
            </det>
            <det nItem="2">
              <prod>
                <xProd>Caneta Esferografica Azul</xProd>
                <qCom>50.0000</qCom>
                <uCom>UN</uCom>
                <vUnCom>1.5000</vUnCom>
              </prod>
            </det>
          </infNFe>
        </NFe>
      </nfeProc>
    `;

    const result = parseInvoiceXML(xml);
    expect(result.items).toHaveLength(2);
    expect(result.competitorPrices).toHaveLength(2);

    const item1 = result.items[0]!;
    expect(item1.description).toBe('PAPEL SULFITE A4');
    expect(item1.quantity).toBe(10);
    expect(item1.unit).toBe('cx');
    expect(item1.winner_unit_price).toBe(25.50);

    // Competitor prices: P1 = 25.50 * 1.016 = 25.91, P2 = 25.50 * 1.0185 = 25.97
    expect(result.competitorPrices[0]!.p1).toBe(25.91);
    expect(result.competitorPrices[0]!.p2).toBe(25.97);

    const item2 = result.items[1]!;
    expect(item2.description).toBe('CANETA ESFEROGRAFICA AZUL');
    expect(item2.quantity).toBe(50);
    expect(item2.unit).toBe('un');
    expect(item2.winner_unit_price).toBe(1.50);
    expect(result.competitorPrices[1]!.p1).toBe(1.52);
    expect(result.competitorPrices[1]!.p2).toBe(1.53);
  });

  it('should successfully parse national NFS-e with single service item', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <tcNfse>
        <infNfse>
          <xDescServ>Manutencao preventiva de ar condicionado escolar</xDescServ>
          <vServ>850.00</vServ>
        </infNfse>
      </tcNfse>
    `;

    const result = parseInvoiceXML(xml);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]!.description).toBe('MANUTENCAO PREVENTIVA DE AR CONDICIONADO ESCOLAR');
    expect(result.items[0]!.quantity).toBe(1);
    expect(result.items[0]!.unit).toBe('un');
    expect(result.items[0]!.winner_unit_price).toBe(850.00);

    // Competitor prices: P1 = 850 * 1.016 = 863.60, P2 = 850 * 1.0185 = 865.73
    expect(result.competitorPrices[0]!.p1).toBe(863.60);
    expect(result.competitorPrices[0]!.p2).toBe(865.73);
  });

  it('should successfully split multiple service items in NFS-e when separated by ***', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <tcNfse>
        <infNfse>
          <xDescServ>*** R$ 450,00 - Servico de Pintura de Portao *** R$ 300,50 - Troca de Fechaduras</xDescServ>
          <vServ>750.50</vServ>
        </infNfse>
      </tcNfse>
    `;

    const result = parseInvoiceXML(xml);
    expect(result.items).toHaveLength(2);

    const item1 = result.items[0]!;
    expect(item1.description).toBe('SERVICO DE PINTURA DE PORTAO');
    expect(item1.quantity).toBe(1);
    expect(item1.winner_unit_price).toBe(450.00);
    expect(result.competitorPrices[0]!.p1).toBe(457.20); // 450 * 1.016
    expect(result.competitorPrices[0]!.p2).toBe(458.32); // 450 * 1.0185

    const item2 = result.items[1]!;
    expect(item2.description).toBe('TROCA DE FECHADURAS');
    expect(item2.quantity).toBe(1);
    expect(item2.winner_unit_price).toBe(300.50);
  });

  it('should throw Error when XML format is unsupported', () => {
    const unsupportedXml = `<?xml version="1.0" encoding="UTF-8"?>
      <randomRoot>
        <someTag>Qualquer Conteudo</someTag>
      </randomRoot>
    `;

    expect(() => parseInvoiceXML(unsupportedXml)).toThrow('XML não suportado');
  });

  it('should throw Error when XML is malformed', () => {
    const malformedXml = `<nfeProc><NFe><prod>Open without close`;

    expect(() => parseInvoiceXML(malformedXml)).toThrow();
  });

  it('should extract total discount from NF-e <ICMSTot><vDesc>', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <nfeProc xmlns="http://www.portalfiscal.inf.br/nfe">
        <NFe>
          <infNFe>
            <det nItem="1">
              <prod>
                <xProd>Arroz Branco 5kg</xProd>
                <qCom>10.0000</qCom>
                <uCom>PCT</uCom>
                <vUnCom>25.0000</vUnCom>
                <vDesc>15.50</vDesc>
              </prod>
            </det>
            <total>
              <ICMSTot>
                <vProd>250.00</vProd>
                <vDesc>15.50</vDesc>
                <vNF>234.50</vNF>
              </ICMSTot>
            </total>
          </infNFe>
        </NFe>
      </nfeProc>
    `;

    const result = parseInvoiceXML(xml);
    expect(result.discount).toBe(15.5);
  });

  it('should fallback to summing item-level <prod><vDesc> when <ICMSTot> is absent', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <nfeProc xmlns="http://www.portalfiscal.inf.br/nfe">
        <NFe>
          <infNFe>
            <det nItem="1">
              <prod>
                <xProd>Item A</xProd>
                <qCom>2</qCom>
                <uCom>UN</uCom>
                <vUnCom>50.00</vUnCom>
                <vDesc>3.25</vDesc>
              </prod>
            </det>
            <det nItem="2">
              <prod>
                <xProd>Item B</xProd>
                <qCom>1</qCom>
                <uCom>UN</uCom>
                <vUnCom>40.00</vUnCom>
                <vDesc>1.75</vDesc>
              </prod>
            </det>
          </infNFe>
        </NFe>
      </nfeProc>
    `;

    const result = parseInvoiceXML(xml);
    expect(result.discount).toBe(5);
  });

  it('should match SEFAZ NF-e total (R$ 2.738,64) using per-item 2-decimal rounding for fractional produce items', () => {
    const fractionalItems = [
      { description: 'ABÓBORA', quantity: 17.69, winner_unit_price: 5.243, expectedVProd: 92.75 },
      { description: 'ALFACE', quantity: 0.75, winner_unit_price: 11.41, expectedVProd: 8.56 },
      { description: 'BANANA', quantity: 84.3, winner_unit_price: 5.49, expectedVProd: 462.81 },
      { description: 'BATATA DOCE', quantity: 82.7, winner_unit_price: 5.116, expectedVProd: 423.09 },
      { description: 'CEBOLA', quantity: 22.0, winner_unit_price: 6.64, expectedVProd: 146.08 },
      { description: 'CENOURA', quantity: 10.0, winner_unit_price: 6.375, expectedVProd: 63.75 },
      { description: 'CHUCHU', quantity: 4.0, winner_unit_price: 6.84, expectedVProd: 27.36 },
      { description: 'COENTRO', quantity: 4.0, winner_unit_price: 14.236, expectedVProd: 56.94 },
      { description: 'GOIABA', quantity: 88.15, winner_unit_price: 6.143, expectedVProd: 541.51 },
      { description: 'MACAXEIRA', quantity: 97.329, winner_unit_price: 4.64, expectedVProd: 451.61 },
      { description: 'MELANCIA', quantity: 93.2, winner_unit_price: 3.343, expectedVProd: 311.57 },
      { description: 'PIMENTÃO', quantity: 4.35, winner_unit_price: 8.645, expectedVProd: 37.61 },
      { description: 'TOMATE', quantity: 21.0, winner_unit_price: 5.476, expectedVProd: 115.0 }
    ];

    for (const item of fractionalItems) {
      expect(calcItemTotal(item.quantity, item.winner_unit_price)).toBe(item.expectedVProd);
    }

    const total = sumItemTotals(
      fractionalItems,
      it => it.quantity,
      it => it.winner_unit_price
    );
    expect(total).toBe(2738.64);
    expect(roundCurrency(1.005)).toBe(1.01);
  });
});
